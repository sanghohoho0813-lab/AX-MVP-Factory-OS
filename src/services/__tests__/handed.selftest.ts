/**
 * D-1120 전문가에게 넘긴 일 — 적기 · 여쭤볼 때 · 이름을 가린 글 · 회사 정보는 여쭤본 뒤에만 · 확인할 것 · 일정 · 모으기 · 합치기 · 말로.
 */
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
import { bareExpert, chaseText, expertCall, expertTo, expertsOf, giveText, handedAsks, handedList, handedState, okText, openHanded, quietDays, roleOfWork, withHanded, withHandedAsked, withHandedNews, withHandedStatus, type HandedInput } from '../handed'
import { handedAsk, handedSaid } from '../command/handedSay'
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
  check('일정 1 답 받기로 한 날', ev?.date === '2027-01-28' && ev.title === '특허 출원 — 김정훈 변리사님 답 받는 날', ev)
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

console.log(`전문가에게 넘긴 일: ${passed} passed, ${failed} failed`)
if (failed) process.exitCode = 1
