/**
 * D-1120 전문가에게 넘긴 일 — 적기 · 여쭤볼 때 · 이름을 가린 글 · 회사 정보는 여쭤본 뒤에만 · 확인할 것 · 일정 · 모으기 · 합치기 · 말로.
 */
import { blindText } from '../blindWords'
import type { ClientOpsRecord, HandedWork } from '../../types/clientOps'
import { normalizeClientOps } from '../clientOpsService'
import { buildClientSchedule } from '../clientOpsSchedule'
import { gatheredRecord } from '../clientGather'
import { conflictRows, mergeClientEdits } from '../clientMerge'
import { buildDecisions, withDecisionAnswer } from '../decisions'
import { buildMeetCare } from '../meetCare'
import { buildMonthNews } from '../monthNews'
import { withSteps } from '../workSteps'
import { withService } from '../clientOpsService'
import { bareExpert, chaseText, docsToGive, expertCall, expertTo, expertsOf, giveText, heldDocNames, hidden, handedAsks, handedList, handedState, okText, openHanded, quietDays, roleOfWork, withHanded, withHandedAsked, withHandedNews, withHandedStatus, type HandedInput } from '../handed'
import { handedAsk, handedSaid } from '../command/handedSay'
import { clientAsk } from '../command/clientCommand'
import { planCommand, type PlanContext } from '../command/router'
import { listAsk } from '../command/listCommand'
import { runListAsk } from '../command/listRun'
void listAsk

let passed = 0
let failed = 0
function check(name: string, ok: boolean, detail: unknown = ''): void {
  if (ok) passed += 1
  else {
    failed += 1
    console.log(`FAIL ${name} — ${(typeof detail === 'string' ? detail : JSON.stringify(detail))?.slice(0, 900)}`)
  }
}
const sorted = (v: unknown): unknown => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort().map(([k, x]) => [k, sorted(x)])) : v)
const same = (a: unknown, b: unknown) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b))
const TODAY = '2027-01-20'
const decs = (r: ClientOpsRecord, day: string) => buildDecisions(r, day, [])
const news1 = (r: ClientOpsRecord) => buildMonthNews(r, [], TODAY, '2027-01')
const at = (day: string): string => `${day}T03:00:00.000Z`
const base = (over: Record<string, unknown> = {}): ClientOpsRecord =>
  normalizeClientOps({
    id: 'c1', companyName: '(주)한솔테크', representativeName: '김한솔', contactName: '김한솔', contactPhone: '010-7777-1234', businessNumber: '123-45-67890', industry: '제조업 / 정밀기계 부품', employeeCount: '12명', businessAddress: '경기도 화성시 동탄대로 1', establishedAt: '2021-03-02', status: 'active', createdAt: at('2026-06-01'), updatedAt: at('2026-06-01'), activity: [], ...over,
  } as never)
const input = (over: Partial<HandedInput> = {}): HandedInput => ({ id: 'h1', role: 'patent', name: '김정훈 변리사님', phone: '02-123-4567', what: '특허 출원', workKey: 'patent', on: '2027-01-10', due: '', ok: true, ...over })
const give = (r: ClientOpsRecord, over: Partial<HandedInput> = {}, today = '2027-01-10') => withHanded(r, input(over), today, at(today))

/* ── 적기 ── */
{
  const r = give(base())
  const h = openHanded(r)[0]
  check('적기 1 한 줄이 남는다(이름은 호칭을 떼고)', r.handed?.length === 1 && h.name === '김정훈' && h.what === '특허 출원' && h.okOn === '2027-01-10', h)
  check('적기 2 두 번 눌러도 한 줄 · 기록도 한 줄', give(r).handed?.length === 1 && give(r) === r && r.activity.filter((a) => /넘김/.test(a.text)).length === 1, r.activity)
  check('적기 3 저장을 거쳐도 그대로', same(normalizeClientOps(JSON.parse(JSON.stringify(r)) as never).handed, r.handed), normalizeClientOps(JSON.parse(JSON.stringify(r)) as never).handed)
  check('적기 4 무슨 일인지 없으면 적지 않는다', withHanded(base(), input({ what: '  ' }), TODAY, at(TODAY)).handed === undefined)
  check('적기 5 앞날을 넘긴 날로 적지 않는다', give(base(), { on: '2027-05-01' }).handed?.[0].on === '2027-01-10')
  const fixed = give(r, { name: '박서연', due: '2027-02-01' })
  check('적기 6 같은 줄을 고친다(새 기록 0)', fixed.handed?.length === 1 && fixed.handed[0].name === '박서연' && fixed.handed[0].due === '2027-02-01' && fixed.activity.length === r.activity.length)
  const blind = give(base(), { ok: false })
  check('적기 7 아직 여쭤보지 않았으면 여쭌 날이 없다', blind.handed?.[0].okOn === undefined)
  check('적기 8 나중에 여쭤보면 그날이 남는다', withHanded(blind, input({ ok: true }), '2027-01-15', at('2027-01-15')).handed?.[0].okOn === '2027-01-15')
  check('읽기 1 이상한 값은 버린다', normalizeClientOps({ ...r, handed: [{ id: 'x' }, null, { id: 'y', what: '일', role: '이상', on: '어제' }, { ...h, status: '모름', news: [{ on: 'x', text: '글' }, { on: '2027-01-11', text: ' 소식 ' }] }] } as never).handed?.length === 1)
  check('읽기 2 칸이 없으면 칸을 만들지 않는다', !('handed' in base()))
}
/* ── 업무 순서의 걸음 ── */
{
  const steps = ['기술 내용 정리하기', '변리사에게 전달하기', '출원 확인하기'].map((text, i) => ({ id: `s${i}`, text, ...(i === 0 ? { doneOn: '2027-01-05' } : {}) }))
  const r = withSteps(withService(base(), 'patent', { status: 'in_progress' }), 'patent', steps as never)
  check('걸음 1 회사 정보를 넣어 넘기면 그 걸음도 끝', give(r).services.patent.steps?.[1].doneOn === '2027-01-10', give(r).services.patent.steps)
  check('걸음 2 물어본 것만으로는 끝난 것이 아니다', give(r, { ok: false }).services.patent.steps?.[1].doneOn === undefined)
  const other = withSteps(withService(base(), 'patent', { status: 'in_progress' }), 'patent', [{ id: 'a', text: '출원 확인하기' }] as never)
  check('걸음 3 다른 걸음은 건드리지 않는다', give(other).services.patent.steps?.[0].doneOn === undefined)
}
/* ── 여쭤볼 때 ── */
{
  const r = give(base())
  const q = (day: string, x: ClientOpsRecord = r) => quietDays(openHanded(x)[0], day)
  check('때 1 엿새까지는 조용히', q('2027-01-16') === null)
  check('때 2 이레째부터', q('2027-01-17')?.days === 7)
  const asked = withHandedAsked(r, 'h1', '2027-01-17', at('2027-01-17'))
  check('때 3 여쭌 날부터 다시 센다', q('2027-01-20', asked) === null && q('2027-01-31', asked) !== null)
  check('때 4 같은 날 두 번 여쭤도 한 번', withHandedAsked(asked, 'h1', '2027-01-17', at('2027-01-17')) === asked)
  const news = withHandedNews(r, 'h1', '초안을 다음 주에 보내 주신대요', '2027-01-15', at('2027-01-15'), '2027-01-22')
  check('때 5 받기로 한 날이 있으면 그날까지 기다린다', q('2027-01-22', news) === null)
  check('때 6 그날이 지나면 여쭤본다', q('2027-01-23', news)?.late === true && q('2027-01-23', news)?.days === 1, q('2027-01-23', news))
  const lateAsked = withHandedAsked(news, 'h1', '2027-01-23', at('2027-01-23'))
  check('때 7 지난 뒤 여쭤봤으면 바로 또 묻지 않는다', q('2027-01-24', lateAsked) === null && q('2027-02-10', lateAsked) !== null)
  const heard = withHandedNews(news, 'h1', '출원했대요', '2027-01-24', at('2027-01-24'))
  check('때 8 지난 뒤 소식이 왔으면 늦은 것이 아니다', q('2027-01-25', heard) === null)
  check('때 9 소식 같은 글 두 번은 한 줄', withHandedNews(heard, 'h1', '출원했대요', '2027-01-24', at('2027-01-24')) === heard)
  const done = withHandedStatus(heard, 'h1', 'done', '2027-01-30', at('2027-01-30'))
  check('때 10 끝나면 묻지 않는다', openHanded(done).length === 0 && handedAsks(done, '2027-03-01').length === 0 && done.handed?.[0].doneOn === '2027-01-30')
  const again = withHandedStatus(done, 'h1', 'open', '2027-02-01', at('2027-02-01'))
  check('때 11 다시 열면 끝난 날이 지워진다', again.handed?.[0].doneOn === undefined && again.handed?.[0].status === 'open')
  check('줄 1', handedState(openHanded(r)[0], '2027-01-21') === '1/10에 넘김 · 12일째 · 아직 소식 없음', handedState(openHanded(r)[0], '2027-01-21'))
  check('줄 2', handedState(openHanded(news)[0], '2027-01-21') === '1/10에 넘김 · 12일째 · 1/22까지 받기로 · 마지막 소식 1/15', handedState(openHanded(news)[0], '2027-01-21'))
  check('줄 3', handedState(openHanded(news)[0], '2027-01-25').includes('1/22까지 받기로 했는데 아직'), handedState(openHanded(news)[0], '2027-01-25'))
  check('줄 4 오늘 넘긴 일', handedState(openHanded(r)[0], '2027-01-10') === '오늘 넘김', handedState(openHanded(r)[0], '2027-01-10'))
}
/* ── 글 ── */
{
  const r = base({ documents: { businessRegistration: { received: true, receivedAt: '2027-01-02', issuedOn: '2027-01-02', expiresOn: '', memo: '', fileName: '등록증.pdf' } } })
  const h: HandedWork = openHanded(give(r))[0]
  const blind = giveText(r, h, { named: false, contact: true, bizNo: true, docs: ['사업자등록증'], note: '시제품이 있습니다' }, TODAY, '컨설턴트 이상호')
  check('글 1 여쭤보기 전 글에는 회사 · 대표 이름 · 번호 · 주소가 없다', !/한솔|김한솔|7777|123-45|화성|동탄|등록증/.test(blind) && /경기/.test(blind) && /제조/.test(blind), blind)
  check('글 2 물어보는 말과 덧붙인 말', blind.includes('김정훈 변리사님') && blind.includes('특허 출원을 맡아 주실 수 있는지') && blind.includes('시제품이 있습니다') && blind.includes('컨설턴트 이상호입니다'), blind)
  const named = giveText(r, h, { named: true, contact: true, bizNo: false, docs: ['사업자등록증'], note: '' }, TODAY, '이상호')
  check('글 3 여쭤본 뒤에는 회사 이름 · 연락처 · 서류', named.includes('(주)한솔테크 특허 출원을 부탁드립니다') && named.includes('김한솔 · 010-7777-1234') && named.includes('사업자등록증'), named)
  check('글 4 번호는 켠 것만', !named.includes('123-45-67890') && giveText(r, h, { named: true, contact: false, bizNo: true, docs: [], note: '' }, TODAY, '').includes('123-45-67890') && !giveText(r, h, { named: true, contact: false, bizNo: true, docs: [], note: '' }, TODAY, '').includes('010-7777'))
  const ok = okText(r, h, '이상호')
  check('글 5 대표님께 여쭙는 글', ok.includes('특허 출원은 김정훈 변리사님과 함께 진행하려고 합니다') && ok.includes('전해 드려도 괜찮으실까요'), ok)
  check('글 6 누가 해야 하는 일이라고 단정하지 않는다 · 비용 이야기를 대신하지 않는다', !/해야만|법으로|의무|수수료|소개비|사례비/.test(ok + named + blind), ok + named + blind)
  const firm = openHanded(give(r, { name: '가온특허법인' }))[0]
  check('글 7 사무소면 이름 그대로 · 조사', expertCall(firm) === '가온특허법인' && expertTo(firm) === '가온특허법인에' && okText(r, firm, '').includes('가온특허법인과 함께'), okText(r, firm, ''))
  check('글 8 이름을 모르면 호칭만', expertCall({ role: 'tax', name: '' }) === '세무사님' && expertTo({ role: 'tax', name: '' }) === '세무사님께')
  check('글 9 어디까지 됐는지 — 여쭤본 것이면 회사 이름', chaseText(r, h, '').includes('1월 10일에 부탁드린 (주)한솔테크 특허 출원 건'), chaseText(r, h, ''))
  const b = openHanded(give(r, { ok: false }))[0]
  check('글 10 이름을 가리고 물어봤으면 여쭙는 글에도 회사 이름이 없다', !chaseText(r, b, '').includes('한솔') && !handedAsks(give(r, { ok: false }), '2027-02-20')[0].text.includes('한솔'), chaseText(r, b, ''))
  for (const t of [blind, named, ok, chaseText(r, h, '')]) check('글 11 을(를) 없음', !/\((?:를|이|는|과|와)\)/.test(t), t)
}
/* ── 맡을 분 · 전에 맡긴 분 ── */
{
  const pairs: [string, string | null][] = [['특허 출원', 'patent'], ['상표 등록', 'patent'], ['고용지원금', 'labor'], ['육아휴직 지원금', 'labor'], ['취업규칙', 'labor'], ['법인 설립 등기', 'law'], ['정관 변경', 'law'], ['경정청구', 'tax'], ['창업감면', 'tax'], ['가지급금 정리', 'tax'], ['정책자금', null], ['벤처인증', null], ['홈페이지', null], ['마케팅', null]]
  for (const [w, want] of pairs) check(`맡을 분 ${w}`, roleOfWork(w) === want, roleOfWork(w))
  check('이름 1', bareExpert(' 김정훈 세무사님 ') === '김정훈' && bareExpert('박서연님') === '박서연' && bareExpert('한결세무회계') === '한결세무회계' && bareExpert('세무사') === '', [bareExpert('한결세무회계'), bareExpert('세무사')])
  const one = give(base({ id: 'a' }), { name: '김정훈', phone: '02-1' })
  const two = give(base({ id: 'b' }), { name: '김정훈 변리사', phone: '02-999-8888', on: '2027-01-12' }, '2027-01-12')
  const me = base({ id: 'z', customFields: [{ id: 'f1', label: '담당 세무사', value: '한결세무회계 02-333-4444' }] })
  const list = expertsOf([one, two, me], me)
  check('맡긴 분 1 같은 분은 한 줄 · 새 번호 · 몇 번', list.length === 2 && list[1].name === '김정훈' && list[1].times === 2 && list[1].phone === '02-999-8888', list)
  check('맡긴 분 2 회사 정보에 적어 둔 담당 세무사가 맨 앞', list[0].name === '한결세무회계' && list[0].phone === '02-333-4444' && list[0].role === 'tax', list)
  check('맡긴 분 3 갈래로 거르기', expertsOf([one, two, me], me, 'patent').length === 1)
}
/* ── 다른 화면 ── */
{
  const r = give(base())
  const d = decs(r, '2027-01-20').find((x) => x.kind === 'handed')
  check('확인할 것 1 소식이 없으면 한 줄', !!d && d.title === '김정훈 변리사님께 넘긴 특허 출원 — 소식이 왔나요?' && /\?handed=h1$/.test(d.openPath ?? ''), d)
  if (d) {
    const answered = withDecisionAnswer(r, d, 'yes', [], at('2027-01-20'))
    check('확인할 것 2 글을 복사하면 여쭌 날이 남고 줄이 빠진다', answered.handed?.[0].asked?.at(-1) === '2027-01-20' && !decs(answered, '2027-01-20').some((x) => x.kind === 'handed') && answered.activity[0].kind === 'service_status', answered.activity[0])
    const later = withDecisionAnswer(r, d, 'no', [], at('2027-01-20'))
    check('확인할 것 3 아직 괜찮아요 → 2주 뒤', !decs(later, '2027-01-25').some((x) => x.kind === 'handed') && decs(later, '2027-02-05').some((x) => x.kind === 'handed'))
  }
  check('확인할 것 4 떠난 업체 · 보관한 업체는 묻지 않는다', handedAsks({ ...r, archivedAt: at(TODAY) } as never, TODAY).length === 0 && handedAsks(normalizeClientOps({ ...r, sales: { stage: 'lost', source: '', referrer: '', interests: [], concern: '', expectedFee: null, history: [] } } as never), TODAY).length === 0)
  check('확인할 것 5 일을 마친 업체라도 남은 일은 묻는다', decs({ ...r, status: 'completed' } as never, TODAY).some((x) => x.kind === 'handed'), decs({ ...r, status: 'completed' } as never, TODAY).map((x) => x.kind))
  const due = give(base(), { due: '2027-01-28' })
  const ev = buildClientSchedule(due, TODAY).find((e) => e.id === 'c1:handed:h1')
  check('일정 1 답 받기로 한 날', ev?.date === '2027-01-28' && ev.title === '특허 출원 — 변리사 답 받는 날', ev)
  check('일정 2 끝난 일은 일정에 없다', !buildClientSchedule(withHandedStatus(due, 'h1', 'done', TODAY, at(TODAY)), TODAY).some((e) => e.id.includes(':handed:')))
  const care = buildMeetCare(r, [], TODAY)
  check('미팅 준비 1 만나기 전에 끝낼 일', care.handed.length === 1 && care.handed[0].quiet && care.handed[0].text === '김정훈 변리사님께 넘긴 특허 출원', care.handed)
  const told = withHandedNews(r, 'h1', '대표가 까다롭다고 하심', '2027-01-15', at('2027-01-15'))
  const news = news1(told)
  const line = news.lines.find((l) => l.id === 'hand:h1')
  check('한 일 알리기 1 들은 소식은 꺼 둔 채', !!line && line.on === false, line ?? news.lines)
  const fin = news1(withHandedStatus(told, 'h1', 'done', TODAY, at(TODAY))).lines.find((l) => l.id === 'hand:h1')
  check('한 일 알리기 2 끝난 일도 꺼 둔 채 · 메모는 없이', !!fin && fin.on === false && !fin.text.includes('까다롭'), fin)
  check('목록 1 소식이 없는 것부터', handedList([give(base({ id: 'x' }), { id: 'n', on: '2027-01-19' }, '2027-01-19'), r], null, TODAY)[0].record.id === 'c1')
  const g = gatheredRecord(base({ id: 'keep' }), r, at(TODAY))
  check('모으기 1 따라온다 · 두 번 모아도 한 줄', (g as ClientOpsRecord).handed?.length === 1, (g as ClientOpsRecord).handed)
  const mine = withHandedNews(r, 'h1', '초안 왔대요', '2027-01-18', at('2027-01-18'))
  const theirs = withHandedAsked(r, 'h1', '2027-01-19', at('2027-01-19'))
  const m = mergeClientEdits(r, mine, theirs)
  check('합치기 1 한쪽은 소식 · 한쪽은 여쭘 — 둘 다 남고 묻지 않는다', m.conflicts.length === 0 && m.merged.handed?.[0].news?.length === 1 && m.merged.handed?.[0].asked?.length === 1, m.conflicts)
  const m2 = mergeClientEdits(base(), give(base(), { id: 'p' }), give(base(), { id: 'q', role: 'tax', name: '', what: '결산' }))
  check('합치기 2 서로 다른 일을 적었으면 둘 다', m2.conflicts.length === 0 && m2.merged.handed?.length === 2, m2.conflicts)
  const m3 = mergeClientEdits(r, withHandedStatus(r, 'h1', 'done', TODAY, at(TODAY)), withHandedStatus(r, 'h1', 'off', TODAY, at(TODAY)))
  const rows = conflictRows(m3.conflicts)
  check('합치기 3 둘이 다르게 닫았으면 사람 말로 묻는다', rows.some((x) => x.mine === '끝났어요' && x.theirs === '안 하기로 했어요'), rows)
}
/* ── 말 ── */
{
  const clients = [give(base()), base({ id: 'c2', companyName: '다움에너지' })]
  const ctx = { clients, today: TODAY, aliases: {} } as unknown as PlanContext
  const plan = (t: string, over: Partial<PlanContext> = {}) => planCommand(t, { ...ctx, ...over }) as { kind: string; path?: string; ask?: { key?: string; role?: string | null } } | null
  const asks: [string, string | null][] = [
    ['세무사한테 넘긴 일 뭐 있어', 'tax'], ['노무사에게 맡긴 일 어떻게 됐어?', 'labor'], ['변리사한테 맡긴 거 어디까지 됐어', 'patent'], ['전문가에게 넘긴 일 보여 줘', null], ['법무사한테 의뢰한 건 있어?', 'law'], ['세무사님께 맡긴 일 목록', 'tax'],
  ]
  for (const [t, role] of asks) {
    const p = plan(t)
    check(`말 묻기 · ${t}`, p?.kind === 'list' && p.ask?.key === 'handed' && p.ask.role === role, p)
  }
  check('말 묻기 · 업체를 말하면 그 업체 창', plan('한솔테크 변리사한테 넘긴 일 어떻게 됐어')?.path === '/ops/clients/c1?handed=1', plan('한솔테크 변리사한테 넘긴 일 어떻게 됐어'))
  const res = runListAsk({ key: 'handed', role: null, heard: '전문가에게 넘긴 일' } as never, clients, TODAY)
  check('말 묻기 · 답', res.title === '전문가에게 넘긴 일 1건 — 1건은 소식이 없어 여쭤볼 때예요' && res.rows[0].value.includes('특허 출원 · 김정훈 변리사님') && res.aiText === '', res)
  const says: [string, string, string, string, string][] = [
    ['다움에너지 특허 출원 변리사 김정훈한테 맡겼어', 'patent', '김정훈', '특허 출원', ''],
    ['다움에너지 상표 출원 박서연 변리사님께 의뢰했어', 'patent', '박서연', '상표 출원', ''],
    ['다움에너지 경정청구 세무사한테 넘겼어', 'tax', '', '경정청구', ''],
    ['어제 다움에너지 임원 변경 등기 법무사한테 맡겼어', 'law', '', '임원 변경 등기', '2027-01-19'],
    ['다움에너지 고용지원금 신청을 노무사한테 부탁했어요', 'labor', '', '고용지원금 신청', ''],
    ['다움에너지 세무사한테 결산 맡긴 걸로 적어 줘', 'tax', '', '결산', ''],
    ['다움에너지 특허 변리사한테 넘겨 줘', 'patent', '', '특허', ''],
    ['다움에너지는 변리사님께 특허 맡겼어', 'patent', '', '특허', ''],
  ]
  for (const [t, role, name, what, on] of says) {
    const p = plan(t)
    const q = new URLSearchParams((p?.path ?? '').split('?')[1] ?? '')
    check(`말 적기 · ${t}`, p?.kind === 'open' && q.get('handed') === 'new' && q.get('hr') === role && (q.get('hn') ?? '') === name && (q.get('ht') ?? '') === what && (q.get('hd') ?? '') === on, p)
  }
  const not = ['다움에너지 특허 변리사한테 넘겨야 돼', '다움에너지 변리사한테 특허 맡기라고 알려 줘', '다움에너지 세무사한테 서류 넘겼어', '다움에너지 세무사한테 자료 보냈어', '다움에너지 세무사한테 아직 안 넘겼어', '다움에너지 특허 변리사한테 맡겨도 돼?', '다움에너지 특허 변리사한테 맡겼어?', '다움에너지 잔금 받을 때까지 챙겨 줘', '맡긴 일 어떻게 돼 가', '세무사 일정 뭐 있어', '특허 어떻게 맡겨', '세무사한테 맡기면 얼마야']
  for (const t of not) {
    const p = plan(t)
    check(`말 아님 · ${t}`, !(p?.path ?? '').includes('handed=') && p?.ask?.key !== 'handed', p)
  }
  check('말 아님 · 읽기 함수', handedAsk('세무사한테 넘길 일 적어 줘') === null && handedSaid('다움에너지 계약서 세무사한테 넘겼어', ['다움에너지'], TODAY) !== undefined)
}

/* ── 독립 검토에서 나온 것 ── */
{
  const LEAK = /한솔테크|김한솔|7777|1234|123-45|abcd|900101|박철수|20%|가지급금 3억/
  const blindOf = (over: Record<string, unknown>, what: string, note = '') => giveText(base(over), { role: 'patent', name: '김정훈', what }, { named: false, contact: true, bizNo: true, docs: [], note }, TODAY, '미래AI랩 김상호 대표')
  const spots: [string, string][] = [
    ['일 이름', blindOf({}, '한솔테크 특허 출원')],
    ['일 이름 (주)', blindOf({}, '(주)한솔테크의 특허 출원')],
    ['덧붙일 말', blindOf({}, '특허 출원', '한솔테크 김한솔 010-7777-1234 비밀번호 abcd1234! 900101-1234567')],
    ['사업자번호', blindOf({}, '특허 출원', '사업자번호 123-45-67890 · 메일 han@hansoltech.co.kr')],
    ['업종에 회사 이름', blindOf({ industry: '한솔테크 정밀기계' }, '특허 출원')],
    ['업종에 대표', blindOf({ industry: '대표 김한솔 휴대폰 케이스' }, '특허 출원')],
    ['메모가 붙은 일', blindOf({}, '특허 출원 (영업자 박철수 20%)')],
    ['줄표 뒤 메모', blindOf({}, '연구소 — 가지급금 3억 정리 먼저')],
  ]
  for (const [name, text] of spots) check(`가림 · ${name}`, !LEAK.test(text) && !/hansoltech/.test(text), text)
  check('가림 · 일 이름은 남는다', spots[0][1].includes('\n특허 출원을 맡아 주실 수 있는지') && spots[1][1].includes('\n특허 출원을 맡아'), spots[1][1])
  check('가림 · 업종은 남는다', spots[4][1].includes('정밀기계 회사') && spots[5][1].includes('휴대폰 케이스 회사'), [spots[4][1], spots[5][1]])
  check('가림 · 주소가 적힌 업종은 끝 낱말만', !/화성|동탄/.test(blindOf({ industry: '경기도 화성시 동탄 음식점' }, '상표 출원')) && blindOf({ industry: '경기도 화성시 동탄 음식점' }, '상표 출원').includes('음식점 회사'))
  check('가림 · 업종이 회사 이름뿐이면 끝 낱말만', !/가온/.test(blindOf({ companyName: '가온카페', industry: '가온카페' }, '상표 출원')) && blindOf({ companyName: '가온카페', industry: '가온카페' }, '상표 출원').includes('카페 회사'))
  check('가림 · 가구 · 공구 · 전시 업종은 그대로', ['가구 제조', '공구 도매', '전시 기획', '도로 포장'].every((v) => blindOf({ industry: v }, '상표 출원').includes(`${v} 회사`)))
  check('가림 · 멀쩡한 덧붙일 말은 그대로', blindOf({}, '특허 출원', '시제품이 있고 아직 공개하지 않았습니다').includes('· 시제품이 있고 아직 공개하지 않았습니다'))
  check('가림 · 뺀 것이 있으면 알린다', hidden(base(), ['한솔테크 특허 출원']) && hidden(base(), ['특허 출원', '김한솔 대표님 급하심']) && !hidden(base(), ['특허 출원', '이달 안에 부탁드립니다']))
  // 사람이 적는 온갖 꼴 — 하나라도 남으면 안 된다
  const secret = (over: Record<string, unknown>, what: string, note: string, words: string[]) => {
    const body = blindOf(over, what, note).split('\n').slice(1).join('\n').replace(/\s/g, '')
    const left = words.filter((w) => body.includes(w.replace(/\s/g, '')))
    check(`가림 · ${[what, note].filter(Boolean).join(' / ')}`, left.length === 0, body)
  }
  for (const w of ['한솔테크 특허', '한솔 테크 특허', '한솔테크가 개발한 장치 특허', '주식회사 한솔테크 특허', '주식회사한솔테크 특허', '한솔 특허 출원', '한솔텍 특허', '한솔테크에서 만든 장치 특허']) secret({}, w, '', ['한솔'])
  for (const w of ['한솔의 특허', '한솔이 개발한 장치', '한솔에서 만든 장치', '(주)한솔 특허', '주식회사한솔 특허', '한솔은 신규 출원', '한솔 (주) 특허']) secret({ companyName: '(주)한솔', representativeName: '이영희' }, w, '', ['한솔'])
  for (const [rep, word] of [['대표 김한솔', '김한솔'], ['김한솔(대표)', '김한솔'], ['김한솔 010-1111-2222', '김한솔'], ['김한솔, 이영희', '이영희'], ['공동대표 김한솔', '김한솔'], ['김 한솔', '김한솔'], ['응우옌 티 란', '응우옌'], ['John Smith', 'John']] as const)
    secret({ companyName: '다움에너지', representativeName: rep, contactName: '' }, `${word}${/[A-Za-z]/.test(word) ? ' Smith' : ''} 명의 특허`, '', [word])
  for (const w of ['박과장 아이디어 특허', '박지민과장 특허', '김대표 특허', '김 대표님 특허', '대표 김한솔 명의 특허', '김  한  솔 명의 특허', '한솔 대표님 특허']) secret({ companyName: '다움에너지', contactName: '박지민 과장' }, w, '', ['박', '김', '한솔'])
  for (const [note, word] of [['(043)222-3333', '3333'], ['+82 10-2222-3333', '3333'], ['+821022223333', '3333'], ['010 2222 3333', '3333'], ['01022223333', '3333'], ['대표전화 1588-1234', '1234'], ['123 45 67890', '67890'], ['123-45-67890', '67890'], ['hs @ hansol.co.kr', 'hansol'], ['www.hansol.co.kr', 'hansol'], ['hansol.com 참고', 'hansol'], ['인스타 hansol_tech', 'hansol'], ['@hansol_tech', 'hansol'], ['충북 청주시 흥덕구 대농로 12번길 3', '대농로'], ['오송읍 연제리 100', '연제리 100'], ['800101생', '800101'], ['생년월일 1980.01.01', '1980'], ['10-2024-0012345', '0012345'], ['특허 제10-1234567호', '1234567'], ['계좌 110-123-456789', '456789'], ['차량 12가3456', '3456']] as const)
    secret({}, '특허 출원', `참고 ${note}`, [word])
  check('가림 · 일 이름에 적은 금액', !/300|만/.test(blindOf({}, '특허 출원 300만원').split('\n')[1]) && blindOf({}, '특허 출원', '비용은 300만원 안쪽 희망').includes('300만원'))
  // 멀쩡한 글은 깨지 않는다
  for (const [name, what] of [['(주)디자인', '디자인 출원'], ['(주)특허', '특허 출원'], ['고용지원', '고용지원금 신청'], ['AI', 'AI 챗봇 특허 출원'], ['(주)한국', '한국 상표 출원']] as const) check(`안 깨짐 · ${name}`, blindOf({ companyName: name }, what).includes(what), blindOf({ companyName: name }, what))
  check('안 깨짐 · 올리브오일(회사 이름을 넣은 글)', giveText(base({ companyName: '올리브' }), { role: 'patent', name: '', what: '올리브오일 추출 특허' }, { named: true, contact: false, bizNo: false, docs: [], note: '' }, TODAY, '').includes('올리브 올리브오일 추출 특허를'))
  for (const n of ['도면 파일 3개 있음', '출원 비용 300000원 안쪽 희망', '2027년 2월 안에 출원 희망', '공개일 2026-12-01 이라 급합니다', '치수 010 x 1234 x 5678', '모델명 X-010-1234-5678', '청구항 10~12개', 'ISO 9001-2015 인증 있음', '기간은 2027.01.20~2027.02.20', '별도로 2건 더 있습니다', '그대로 3개월 안에', '수량 2000000000개']) check(`안 깨짐 · ${n}`, blindOf({}, '특허 출원', n).includes(`· ${n}`), blindOf({}, '특허 출원', n))
  for (const [p, what] of [['고정', '고정 장치 특허'], ['이동', '이동 장치 특허'], ['정밀', '정밀 가공 특허']] as const) check(`안 깨짐 · 이름 ${p}`, blindOf({ representativeName: p }, what).includes(what), blindOf({ representativeName: p }, what))
  // 업종 칸의 지역
  for (const [v, want] of [['대구탕 전문점', '대구탕 전문점'], ['제주감귤 가공', '제주감귤 가공'], ['부산어묵 제조', '부산어묵 제조'], ['서울우유 대리점', '서울우유 대리점'], ['경기용품 도매', '경기용품 도매'], ['청주시 정밀기계 제조', '정밀기계 제조'], ['충북 청주시 흥덕구 정밀기계 제조', '정밀기계 제조'], ['흥덕구 카페', '카페'], ['010-2222-3333 정밀기계', '정밀기계']] as const) check(`업종 · ${v}`, blindOf({ industry: v }, '상표 출원').includes(`경기 ${want} 회사`), blindOf({ industry: v }, '상표 출원'))
  const bl = withHanded(base(), input({ ok: false, what: '한솔테크 특허' }), '2027-01-10', at('2027-01-10'))
  check('가림 · 여쭙는 글도', !LEAK.test(chaseText(bl, openHanded(bl)[0], '')) && chaseText(bl, openHanded(bl)[0], '').includes('여쭤본 특허 건으로'), chaseText(bl, openHanded(bl)[0], ''))
  const named = giveText(base(), { role: 'patent', name: '김정훈', what: '한솔테크 특허 출원 (영업자 박철수 20%)' }, { named: true, contact: false, bizNo: false, docs: [], note: '홈택스 비밀번호 abcd1234!' }, TODAY, '')
  check('이름 넣은 글 · 회사 이름은 한 번 · 메모 · 비밀번호 0', named.includes('(주)한솔테크 특허 출원을 부탁드립니다') && !/박철수|abcd/.test(named), named)
  check('대표님께 여쭤볼 글 · 메모 0', !/박철수|20%/.test(okText(base(), { role: 'patent', name: '김정훈', what: '특허 출원 (영업자 박철수 20%)' }, '')))
  check('대표님께 여쭤볼 글 · 민감한 일은 이름 없이', okText(base(), { role: 'tax', name: '', what: '가지급금 정리' }, '').includes('맡겨 주신 일은 세무사님과'), okText(base(), { role: 'tax', name: '', what: '가지급금 정리' }, ''))
  check('저장 · 비밀번호 · 주민번호는 적지 않는다', !/abcd1234|900101-1/.test(JSON.stringify(withHandedNews(give(base()), 'h1', '비밀번호 abcd1234! 900101-1234567 로 들어가래요', TODAY, at(TODAY)).handed)))

  // 서류
  const held = base({ documents: { businessRegistration: { received: true, note: '' }, representativeId: { received: true, note: '' } } })
  check('서류 · 신분증은 저절로 켜지 않는다', same(docsToGive(held, 'patent', TODAY), ['사업자등록증']) && !heldDocNames(held, TODAY).some((n) => /신분증|인증서/.test(n)), [docsToGive(held, 'patent', TODAY), heldDocNames(held, TODAY)])

  // 전에 맡긴 분
  const from = (label: string, value: string) => expertsOf([], base({ customFields: [{ id: 'f', label, value }] }), undefined).map((x) => `${x.name}|${x.phone}`)[0] ?? ''
  const cells: [string, string, string][] = [
    ['세무사 수수료', '건당 30만원', ''], ['기장료', '월 15만원', ''], ['기장 세무사 사무실', '가온세무회계 비번 1234', '가온세무회계|'], ['담당 세무사', '이영희 세무사 010-2222-3333 (월 기장료 22만원)', '이영희|010-2222-3333'],
    ['세무사', '영업자 박철수 소개', ''], ['세무사', '없음', ''], ['세무사', '모름', ''], ['세무사', '직접', ''], ['세무사', 'tax@gaon.kr', ''], ['세무사', '이영희', '이영희|'], ['담당 세무사', '세무법인 가온 02-123-4567', '세무법인 가온|02-123-4567'],
    ['변리사', '김정훈 변리사님', '김정훈|'], ['세무사', '김철수 공인회계사', '김철수 회계사|'], ['노무사', '노무사 정하늘', '정하늘|'],
  ]
  for (const [l, v, want] of cells) check(`전에 맡긴 분 · ${l}: ${v}`, from(l, v) === want, from(l, v))
  const calls: [string, string, string][] = [['tax', '김철수 공인회계사', '김철수 회계사님'], ['tax', '세무사 김철수', '김철수 세무사님'], ['patent', '김정훈 변리사 (특허법인 가온)', '김정훈 변리사님'], ['tax', '세무법인 가온', '세무법인 가온'], ['tax', '가온세무회계', '가온세무회계'], ['labor', '정하늘 노무사님', '정하늘 노무사님'], ['tax', '', '세무사님']]
  for (const [role, name, want] of calls) check(`부르는 말 · ${name}`, expertCall({ role: role as never, name }) === want, expertCall({ role: role as never, name }))

  // 맡을 분
  check('맡을 분 · 세액공제 · 경정청구는 세무사', roleOfWork('통합고용세액공제 경정청구') === 'tax' && roleOfWork('고용증대 세액공제') === 'tax' && roleOfWork('고용지원금 신청') === 'labor' && roleOfWork('상표 출원') === 'patent')

  // 확인할 것
  const three = ['h1', 'h2', 'h3'].reduce((r, id) => give(r, { id, what: `일 ${id}` }), base())
  const first = decs(three, TODAY).filter((d) => d.kind === 'handed')
  const two = first.reduce((r, d) => withDecisionAnswer(r, d as never, 'no', at(TODAY)), three)
  check('확인할 것 · 둘에 답하면 셋째가 나온다', first.length === 2 && decs(two, TODAY).filter((d) => d.kind === 'handed').length === 1, decs(two, TODAY).map((d) => d.id))
  const quiet = decs(give(base()), '2027-01-17').find((d) => d.kind === 'handed')
  const later = withHanded(withDecisionAnswer(give(base()), quiet as never, 'no', at('2027-01-17')), input({ due: '2027-01-19' }), '2027-01-18', at('2027-01-18'))
  check('확인할 것 · 날을 새로 잡았으면 지나고 다시', decs(later, '2027-01-20').some((d) => d.kind === 'handed'), later.decided)
  const sent = withHanded(give(base(), { ok: false }, '2027-01-01'), input({ on: '2027-01-01' }), '2027-01-09', at('2027-01-09'))
  check('확인할 것 · 회사 정보를 보낸 날부터 센다', quietDays(openHanded(sent)[0], '2027-01-09') === null && chaseText(sent, openHanded(sent)[0], '').includes('1월 9일에 부탁드린'), chaseText(sent, openHanded(sent)[0], ''))

  // 답이 왔으면
  const due = give(base(), { due: '2027-01-15' })
  const heard = withHandedNews(due, 'h1', '출원번호 나왔대요', '2027-01-16', at('2027-01-16'))
  const evs = (r: ClientOpsRecord, day: string) => buildClientSchedule(r, day).filter((e) => e.id.includes(':handed:'))
  check('답 · 온 뒤에는 일정에 지난 일로 남지 않는다', evs(due, TODAY).length === 1 && evs(heard, TODAY).length === 0)
  // 그날 전에 들은 이야기는 답인지 모른다 — 사람이 '받기로 한 답이 왔어요' 를 눌렀을 때만 답
  const talk = withHandedNews(give(base(), { due: '2027-01-22' }), 'h1', '아직 작업 중이래요', '2027-01-21', at('2027-01-21'))
  check('답 · 그날 전에 들은 이야기는 답이 아니다', quietDays(openHanded(talk)[0], '2027-01-23')?.late === true && /아직/.test(handedState(openHanded(talk)[0], '2027-01-23')), handedState(openHanded(talk)[0], '2027-01-23'))
  const early = withHandedNews(give(base(), { due: '2027-01-22' }), 'h1', '초안 보내 주셨대요', '2027-01-21', at('2027-01-21'), undefined, true)
  check('답 · 눌렀으면 하루 먼저 온 것도 답이다', quietDays(openHanded(early)[0], '2027-01-23') === null && !/아직/.test(handedState(openHanded(early)[0], '2027-01-23')), handedState(openHanded(early)[0], '2027-01-23'))
  check('답 · 글 없이 눌러도 남는다 · 저장을 거쳐도', withHandedNews(give(base(), { due: '2027-01-22' }), 'h1', '', '2027-01-20', at('2027-01-20'), undefined, true).handed?.[0].news?.[0].text === '답을 받았어요' && normalizeClientOps(JSON.parse(JSON.stringify(early)) as never).handed?.[0].news?.[0].got === '2027-01-22')
  const again = withHandedNews(early, 'h1', '수정본은 2/1까지', '2027-01-23', at('2027-01-23'), '2027-02-01')
  check('답 · 새로 잡은 날에는 앞 답이 답이 아니다', quietDays(openHanded(again)[0], '2027-02-02')?.late === true)
  const moved = withHandedNews(give(base(), { due: '2027-01-15' }), 'h1', '내일까지 준대요', '2027-01-21', at('2027-01-21'), '2027-01-22')
  check('답 · 날을 잡은 소식은 답이 아니다', quietDays(openHanded(moved)[0], '2027-01-23')?.late === true, openHanded(moved)[0])
  check('답 · 저장을 거쳐도 그대로', same(normalizeClientOps(JSON.parse(JSON.stringify(moved)) as never).handed, moved.handed))
  const lost = normalizeClientOps({ ...due, sales: { stage: 'lost', source: '', referrer: '', interests: [], history: [], meetings: [] } } as never)
  check('떠난 업체 · 목록 · 일정에도 없다', handedList([lost], null, TODAY).length === 0 && evs(lost, TODAY).length === 0)
  check('없는 날짜는 버린다', normalizeClientOps({ ...base(), handed: [{ id: 'z', what: '일', role: 'tax', on: '2027-02-31', status: 'open' }] } as never).handed === undefined)

  // 두 기기에서 다른 날 끝냄
  const a = withHandedStatus(due, 'h1', 'done', '2027-01-18', at('2027-01-18'))
  const b = withHandedStatus(due, 'h1', 'done', '2027-01-19', at('2027-01-19'))
  const m = mergeClientEdits(due, a, b)
  check('합치기 · 둘 다 끝냈으면 묻지 않는다', m.conflicts.length === 0 && m.merged.handed?.[0].doneOn === '2027-01-18', [m.conflicts, m.merged.handed])

  // 말로
  const heardSay = (t: string) => handedSaid(t, ['다움에너지'], TODAY)
  const clean: [string, string, string, boolean][] = [
    ['3일 전에 다움에너지 특허 변리사한테 맡겼어', '특허', '2027-01-17', false],
    ['어제저녁에 다움에너지 특허 변리사한테 맡겼어', '특허', '2027-01-19', false],
    ['저번 달에 다움에너지 특허 변리사한테 맡겼어', '특허', '', true],
    ['지난주에 다움에너지 특허 변리사한테 맡겼어', '특허', '', true],
    ['다움에너지 우리 특허 아는 변리사한테 맡겼어', '특허', '', false],
    ['다움에너지 상표도 변리사한테 맡겼어', '상표', '', false],
    ['다움에너지 세무사한테 경정청구 검토해 달라고 부탁했어', '경정청구', '', false],
    ['다움에너지 특허 변리사한테 맡겨 놨어', '특허', '', false],
  ]
  for (const [t, what, on, ask] of clean) {
    const h = heardSay(t)
    check(`말 · ${t}`, h?.what === what && (h?.on ?? '') === on && !!h?.askOn === ask, h)
  }
  for (const t of ['다움에너지 대표님이 직접 세무사한테 맡겼어', '다움에너지가 특허 변리사한테 맡겼어', '다움에너지 급여대장 노무사한테 넘겼어', '다움에너지 세금계산서 세무사한테 넘겼어', '다움에너지 통장내역 세무사한테 넘겼어', '다움에너지 근로계약서 노무사한테 넘겼어', '다움에너지 도장 법무사한테 맡겼어', '다움에너지 세무사한테 견적 부탁했어', '다움에너지 세무사한테 회의 부탁했어'])
    check(`말 아님 · ${t}`, heardSay(t) === null, heardSay(t))
  const whys: [string, boolean][] = [
    ['한솔테크 왜 계약이 안 됐지', true], ['한솔테크 왜 안 됐어', true], ['한솔테크 계약 왜 안 됐어', true], ['한솔테크 이탈 이유 뭐야', true], ['근데 한솔테크는 왜 안 한대', true],
    ['한솔테크 지원사업 왜 안 됐어', false], ['한솔테크 특허 왜 안 됐어', false], ['한솔테크 재계약 왜 안 됐어', false], ['한솔테크 추가 계약 왜 안 됐어', false], ['한솔테크 입금 왜 안 됐어', false], ['한솔테크 대출 왜 안 됐지', false], ['한솔테크 서류 접수 왜 안 됐어', false],
  ]
  for (const [t, yes] of whys) {
    const p = clientAsk(t, [{ id: 'c1', companyName: '(주)한솔테크' }], {})
    check(`까닭 · ${t}`, (p?.kind === 'info' && p.fields.join() === 'why') === yes, p)
  }
}

{
  // 독립 검토 2 — [회사, 대표, 글, 남아도 되는 글]. 이름 · 상호 · 번호는 걷히고 맡길 일의 품목은 남는다
  const src = (companyName: string, representativeName = '', businessAddress = '', contactPhone = '') => ({ companyName, representativeName, contactName: '', businessAddress, contactPhone })
  const rows: [ReturnType<typeof src>, string, string][] = [
    [src('한솔테크', '김민수'), '발명자김민수 확인 부탁', '발명자 확인 부탁'], [src('한솔테크', '김민수'), '대표자는김민수', '대표자는'], [src('한솔테크', '허준'), '발명자는 허준입니다', '발명자는'], [src('한솔테크', '허준'), '허준이고', ''],
    [src('한솔테크', '남궁민수'), '남궁 대표님이 낸 도면', '낸 도면'], [src('한솔테크', '남궁민수'), '민수 대표님', ''], [src('한솔테크', '박나래'), '나래가 낸 아이디어', '낸 아이디어'], [src('한솔테크', 'Nguyen Van An'), 'Nguyen 대표님', ''],
    [src('다온'), '다온비누 상표 출원', '비누 상표 출원'], [src('다온'), '다온샵 상표', '상표'], [src('다온'), '상호는 다온입니다', '상호는'], [src('오름'), '오름김치 상표', '김치 상표'], [src('농업회사법인 새봄'), '새봄딸기 상표', '딸기 상표'],
    [src('커피유통'), '커피 추출기 특허', '커피 추출기 특허'], [src('콘크리트산업'), '콘크리트 거푸집', '콘크리트 거푸집'], [src('비닐산업'), '비닐하우스 개폐 장치', '비닐하우스 개폐 장치'], [src('태양산업'), '태양광 패널', '태양광 패널'],
    [src('금강기공'), '금강송 가구', '금강송 가구'], [src('금강기공'), '금강 집진기', '집진기'], [src('한솔테크', '정수'), '정수 필터 특허', '정수 필터 특허'], [src('한솔테크', '문의준'), '문의 준비 중', '문의 준비 중'],
    [src('김가네식당'), '김가네 로고 상표', '로고 상표'], [src('본죽카페'), '본죽 로고', '로고'], [src('하늘소프트'), '하늘 ERP', 'ERP'], [src('새봄농장'), '새봄 딸기', '딸기'], [src('가람아이앤씨'), '가람 집진기', '집진기'],
    [src('대성기계'), '대성 집진기 특허', '집진기 특허'], [src('대성기계'), '대성공 사례', '대성공 사례'], [src('이음'), '이음새 용접 장치', '이음새 용접 장치'],
    [src('한솔테크', '', '', '010-7777-1234'), '번호 010ㅡ7777ㅡ1234', '번호'], [src('한솔테크'), '010/9999/8888', ''], [src('한솔테크', '', '충북 청주시 흥덕구 오송읍 연제리 100 금강펜테리움 1201호'), '금강펜테리움 1201호로', ''],
    [src('한솔테크', '김수정'), '청구항 수정을 부탁', '청구항 수정을 부탁'],
  ]
  for (const [s, said, want] of rows) {
    const got = blindText(said, s).replace(/\s+/g, ' ').trim()
    check(`가림 · ${s.companyName} ${s.representativeName} · ${said}`, got === want, got)
  }
}

console.log(`전문가에게 넘긴 일: ${passed} passed, ${failed} failed`)
if (failed) process.exitCode = 1
