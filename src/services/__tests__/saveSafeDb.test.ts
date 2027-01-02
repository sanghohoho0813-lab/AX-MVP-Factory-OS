/**
 * D-1022 저장한 것이 말없이 사라지지 않는다 — 진짜 저장 함수로(메모리 클라우드 · 다른 기기는 표를 바로 고친다).
 *  P 업체 기록(잇달아 누름 · 늦은 저장 · 되돌리기 · 서류) · M 모듈 기록 · C 상품표 · F 돈 · 할 일 · 업체 한 벌 · K 컨설팅 프로젝트
 */
import { ctl, getSupabaseClient, seen, tableOf } from './fakeSupabase'
import { __forgetClientSnapshots, askClientConflict, createClient, editClient, LateSavedError, listClients, normalizeClientOps, onClientSaveNews, saveClient, withDocument, withNewFee, withService } from '../clientOpsService'
import { mergeClientEdits, mergeRow, ontoNow, undoEdits, undoLeft } from '../clientMerge'
import { salesStageOf, withSalesStage } from '../salesPipeline'
import { withContractPrep } from '../salesOffer'
import { deleteRow, listRows, saveRow, saveRowChecked } from '../moduleData'
import { saveCatalogItem } from '../catalogPrices'
import { listExpenses, saveExpense } from '../finance/financeStore'
import { createJournalEntry, listJournal } from '../journalService'
import { getProject, overStored, saveProject } from '../consultingStudioService'
import { __forgetUnsure, answerLost, lostWaits } from '../insertOnce'
import { savedBook } from '../../lib/savedBook'
import { patience, waitFor, withPatience } from '../../lib/supabase/patience'
import { clearShelves } from '../../lib/supabase/rowShelf'
import { tableWritten } from '../../lib/supabase/writeMarks'
import { errorText, OFFLINE_TEXT } from '../../lib/errorText'
import { publishUpdate, requestDocument } from '../customerBridgeService'
import { saveThreadPost } from '../marketing/threads'
import { saveIdea } from '../marketing/radarStore'
import { loadIntro, normalizeIntro, saveIntro } from '../introCard'
import { alreadyIn, keptOnto, withoutFailed, type CommitTry } from '../commitUndo'
import type { ClientNote, ClientOpsRecord, DocumentKey } from '../../types/clientOps'

let passed = 0
let failed = 0
function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) {
    passed++
    console.log(`PASS  ${name}`)
  } else {
    failed++
    console.log(`FAIL  ${name}${detail === undefined ? '' : ' — ' + JSON.stringify(detail).slice(0, 500)}`)
  }
}
type Obj = Record<string, unknown>
const W = 'w1'
// 아래 P ~ R 은 '끝내 답을 못 받은' 경우다 — 스스로 다시 보는 것(D-1025)은 맨 끝 S 에서 켠다
lostWaits.ms = []
const note = (id: string, text: string): ClientNote => ({ id, text, pinned: false, createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z' })
const stored = (id: string): ClientOpsRecord => {
  const r = tableOf('operations_clients').get(id)!
  return normalizeClientOps({ ...(r.payload as Partial<ClientOpsRecord>), id, workspaceId: W, companyName: String(r.company_name), status: r.status as ClientOpsRecord['status'], updatedAt: String(r.updated_at) })
}
/** 다른 기기 — 이 창을 거치지 않고 표를 바로 고친다 */
const phone = async (table: string, id: string, f: (p: Obj) => Obj) => {
  const r = tableOf(table).get(id)!
  await getSupabaseClient().from(table).update({ id, payload: f(structuredClone(r.payload as Obj)) }).eq('id', id)
}
const fresh = (name: string) => {
  __forgetClientSnapshots()
  return createClient(W, { companyName: name })
}
const REPORT = 'cretopReport' as DocumentKey
const file = (fileName: string, storagePath: string) => ({ received: true, fileName, storagePath, issuedAt: '' })

/* P — 업체 기록 */
{
  const v0 = await fresh('가')
  const v1 = await saveClient({ ...v0, notes_list: [note('n1', '적은 메모')] })
  await phone('operations_clients', v0.id, (p) => ({ ...p, contactPhone: '010-9999-0000' }))
  await saveClient({ ...v1, industry: '금속' })
  await saveClient(withDocument(v0, REPORT, file('a.pdf', 'w1/a.pdf')))
  const d = stored(v0.id)
  check('P1 다른 기기 고침이 끼어든 뒤 늦게 온 서류 저장 → 메모 · 연락처 · 업종 · 서류가 다 남는다', d.notes_list?.length === 1 && d.contactPhone === '010-9999-0000' && d.industry === '금속' && d.documents[REPORT]?.fileName === 'a.pdf', { n: d.notes_list?.length, p: d.contactPhone, i: d.industry })
}
{
  const v0 = await fresh('나')
  const v1 = await saveClient({ ...v0, notes_list: [note('n1', '적은 메모')] })
  const v2 = await saveClient({ ...v1, contactName: '김' })
  await saveClient({ ...v2, contactName: '' })
  await saveClient(withDocument(v0, REPORT, file('a.pdf', 'w1/a.pdf')))
  const d = stored(v0.id)
  check('P2 적었다 지운 칸이 있어도 늦은 저장이 메모를 지우지 않는다', d.notes_list?.length === 1 && d.documents[REPORT]?.fileName === 'a.pdf', d.notes_list)
}
{
  let v0 = await fresh('다')
  v0 = await saveClient(withSalesStage(v0, 'closing'))
  __forgetClientSnapshots()
  v0 = (await listClients(W)).find((r) => r.id === v0.id)!
  const a = withContractPrep(v0, 'A', true)
  const b = withContractPrep(a, 'B', true)
  const c = withContractPrep(b, 'B', false)
  await Promise.all([a, b, c].map((r) => saveClient(r)))
  const prep = JSON.stringify(stored(v0.id).sales?.contractPrep ?? null)
  check('P3 계약 준비를 빠르게 켰다 끄면 끈 것이 남는다', prep === JSON.stringify(normalizeClientOps(c).sales?.contractPrep ?? null), prep)
  const x = { ...stored(v0.id), notes_list: [note('n5', '잠깐')] }
  const y = { ...x, notes_list: [] }
  await Promise.all([x, y, { ...y, industry: '도매' }].map((r) => saveClient(r)))
  check('P4 넣자마자 지운 메모가 되살아나지 않는다', (stored(v0.id).notes_list ?? []).length === 0 && stored(v0.id).industry === '도매', stored(v0.id).notes_list)
}
{
  const v0 = await fresh('라')
  await phone('operations_clients', v0.id, (p) => ({ ...p, contactPhone: '010-1212-3434' }))
  const next = withSalesStage(v0, 'm1sched')
  const saved = await saveClient(next)
  const back = await editClient(W, v0.id, (now) => undoEdits(v0, normalizeClientOps(next), now))
  check('P5 영업 단계 되돌리기는 단계만 — 저장할 때 합쳐진 다른 기기 연락처는 남는다', salesStageOf(saved) === 'm1sched' && salesStageOf(back) === salesStageOf(v0) && back.contactPhone === '010-1212-3434', { s: salesStageOf(back), p: back.contactPhone })
  const later = { ...withSalesStage(back, 'm1done'), updatedAt: back.updatedAt }
  check('P6 그 뒤 또 고친 칸은 되돌리지 않고 그렇다고 알린다', undoLeft(v0, normalizeClientOps(next), later).length > 0 && undoLeft(v0, normalizeClientOps(next), normalizeClientOps(next)).length === 0)
}
{
  const start = await fresh('마')
  const mine = withDocument(start, REPORT, { ...file('고객.pdf', 'w1/cust.pdf'), issuedAt: '2026-11-01' })
  const theirs = withDocument(start, REPORT, file('내가 올림.pdf', 'w1/mine.pdf'))
  const cell = ontoNow(start, mine, theirs).documents[REPORT]
  check('P7 같은 칸에 서로 다른 파일 — 칸째로 한쪽(저쪽 발급일이 섞이지 않는다)', cell?.storagePath === 'w1/mine.pdf' && !cell.issuedAt, cell)
  const c = mergeClientEdits(start, mine, theirs)
  check('P8 그 칸은 겹친 것 하나로 센다', c.conflicts.length === 1 && c.conflicts[0].path.startsWith('documents.'), c.conflicts.map((x) => x.path))
}

/* M — 모듈 기록 */
{
  const M = 'employment'
  const B = 'employees'
  const base = { memo: '', rounds: [{ id: 'r1', paid: false }] }
  await saveRow(W, M, B, { id: 'e1', data: base })
  await listRows(W, M, B)
  await phone('module_data', 'e1', () => ({ ...base, rounds: [{ id: 'r1', paid: true }] }))
  await saveRowChecked(W, M, B, { id: 'e1', data: { ...base, memo: 'a' }, before: base })
  await phone('module_data', 'e1', () => ({ memo: 'a', rounds: [{ id: 'r1', paid: false }] }))
  const now = (await listRows(W, M, B)).find((r) => r.id === 'e1')!.data
  await saveRowChecked(W, M, B, { id: 'e1', data: { ...now, memo: 'ab' }, before: now })
  check('M1 휴대폰에서 취소한 수령 확인이 되살아나지 않는다', JSON.stringify(tableOf('module_data').get('e1')?.payload) === JSON.stringify({ memo: 'ab', rounds: [{ id: 'r1', paid: false }] }), tableOf('module_data').get('e1')?.payload)

  await listRows(W, M, 'companies')
  await getSupabaseClient().from('module_data').insert({ id: 'emp_co:c1', workspace_id: W, module_key: M, bucket: 'companies', client_id: 'c1', payload: { payday: 25, log: [{ id: 'n1', text: '휴대폰 기록' }] } })
  const first = await saveRowChecked(W, M, 'companies', { id: 'emp_co:c1', clientId: 'c1', data: { fee: 10, log: [] } })
  check('M2 처음 저장인데 다른 기기가 먼저 만든 줄이면 그 위에 합친다', first.data.payday === 25 && first.data.fee === 10 && (first.data.log as unknown[]).length === 1, first.data)
  ctl.loseNext = 1
  const lost = await saveRowChecked(W, M, 'companies', { id: 'emp_co:c2', clientId: 'c2', data: { fee: 5 } }).then(() => '', (e: { message?: string }) => String(e.message))
  await saveRowChecked(W, M, 'companies', { id: 'emp_co:c2', clientId: 'c2', data: { fee: 5, payday: 10 } })
  check('M3 답을 못 받은 첫 저장 뒤 다시 저장해도 그대로 들어간다', lost.includes('fetch') && JSON.stringify(tableOf('module_data').get('emp_co:c2')?.payload) === JSON.stringify({ fee: 5, payday: 10 }), tableOf('module_data').get('emp_co:c2')?.payload)
  await deleteRow(W, M, 'companies', 'emp_co:c2')
  await saveRowChecked(W, M, 'companies', { id: 'emp_co:c2', clientId: 'c2', data: { fee: 7 } })
  check('M4 지운 뒤 같은 번호로 다시 만들면 새 내용만', JSON.stringify(tableOf('module_data').get('emp_co:c2')?.payload) === '{"fee":7}')
  const dotted = mergeRow({ memos: { a: 1 } }, { memos: { 'x.y[0]': '내 것' } }, { memos: { a: 1, 'x.y[0]': '그쪽' } })
  check('M5 이름에 점 · 괄호가 든 칸도 그 칸에', dotted.clash && (dotted.data.memos as Obj)['x.y[0]'] === '내 것' && Object.keys(dotted.data.memos as Obj).length === 1, dotted.data)
}

/* I — 내 소개(D-1135) : 적다 만 창을 닫았다 다시 열어도 다른 기기에서 고친 것을 덮지 않는다 */
{
  const first = normalizeIntro({ line: '서류부터 사후관리까지', does: ['정책자금'], who: '', career: [], track: [], voices: [], phone: true, link: true })!
  await saveIntro(W, first)
  const opened = await loadIntro(W)
  await phone('module_data', `intro_${W}`, (p) => ({ ...p, does: ['정책자금', '고용지원금'], who: '제조업 대표님' }))
  // 창을 닫았다 다시 연다 — 이때 새로 읽으면서 저장 길은 휴대폰 글을 '이미 본 것' 으로 안다
  await loadIntro(W)
  const res = await saveIntro(W, { ...opened!, line: '한 사람이 끝까지 챙깁니다' }, opened)
  const there = tableOf('module_data').get(`intro_${W}`)?.payload as Obj
  check('I1 내가 고친 줄 + 휴대폰에서 고친 칸이 모두 남는다', res.line === '한 사람이 끝까지 챙깁니다' && res.does.length === 2 && res.who === '제조업 대표님' && there.who === '제조업 대표님', there)
  const again = await saveIntro(W, { ...res, career: ['은행 15년'] }, res)
  check('I2 이어서 고쳐도 그대로', again.who === '제조업 대표님' && again.career.length === 1 && again.line === res.line, again)
}

/* C — 상품표 */
{
  const same = (v: Obj) => v
  await saveCatalogItem(W, 'prices', 'z', 1, same)
  ctl.delay = 5
  await Promise.all([saveCatalogItem(W, 'prices', 'A', 100, same), saveCatalogItem(W, 'prices', 'B', 200, same)])
  ctl.delay = 0
  const v = (tableOf('module_data').get('catalog_prices:w1')?.payload as Obj).value as Obj
  check('C1 가격 둘을 잇달아 고쳐도 둘 다 남는다', v.A === 100 && v.B === 200 && v.z === 1, v)
}

/* F — 한 벌 */
{
  const inp = { date: '2026-12-29', name: '커피', category: 'etc', amount: 5000, currency: 'KRW', payMethod: 'corp_card', memo: '', clientId: '' } as unknown as Parameters<typeof saveExpense>[1]
  ctl.loseNext = 1
  const told = await saveExpense(W, inp).then(() => '', (e: { message?: string }) => String(e.message))
  await saveExpense(W, inp)
  check('F1 답을 못 받고 다시 누르면 한 줄', told.includes('fetch') && (await listExpenses(W)).length === 1)
  ctl.loseNext = 1
  await saveExpense(W, { ...inp, name: '택시' }).catch(() => null)
  const taxi = (await listExpenses(W)).find((e) => e.name === '택시')!
  await saveExpense(W, { ...taxi, amount: 9000, memo: '고침' })
  await saveExpense(W, { ...inp, name: '택시' })
  const rides = (await listExpenses(W)).filter((e) => e.name === '택시').map((e) => e.amount).sort()
  check('F2 목록에서 고친 돈을 같은 이름의 새 돈이 덮지 않는다', JSON.stringify(rides) === '[5000,9000]', rides)

  const todo = { entryType: 'follow_up', entryDate: '2026-12-29', content: '가 업체 전화', clientId: 'c1', dueDate: '2026-12-30' } as unknown as Parameters<typeof createJournalEntry>[2]
  ctl.loseNext = 1
  await createJournalEntry(W, 'u1', todo).catch(() => null)
  const table = tableOf('ops_journal_entries')
  const row = [...table.values()][0]
  await getSupabaseClient().from('ops_journal_entries').update({ id: row.id, completed: true, status: 'done' }).eq('id', row.id)
  const again = await createJournalEntry(W, 'u1', todo)
  check('F3 이미 끝낸 할 일을 새 할 일이라고 돌려주지 않는다', !again.completed && again.id !== row.id && table.size === 2, again)

  ctl.loseNext = 1
  await createClient(W, { companyName: '한' }, (m) => ({ ...m, notes: '첫 번째' })).catch(() => null)
  const other = await createClient(W, { companyName: '한' }, (m) => ({ ...m, notes: '이름만 같은 다른 곳' }))
  check('F4 이름만 같은 다른 업체를 앞 업체라고 돌려주지 않는다', other.notes === '이름만 같은 다른 곳', other.notes)
  ctl.loseNext = 1
  const make = () => createClient(W, { companyName: '두' }, (m) => ({ ...m, notes_list: [note(`n_${Math.random()}`, '옮긴 메모')] }))
  await make().catch(() => null)
  const two = await make()
  check('F5 새로 지은 번호가 달라도 같은 업체면 한 벌', [...tableOf('operations_clients').values()].filter((r) => r.company_name === '두').length === 1 && two.companyName === '두')
}

/* K — 컨설팅 프로젝트 */
{
  const T = tableOf('consulting_projects')
  T.set('p1', { id: 'p1', workspace_id: W, client_id: 'c1', title: 't', status: 'active', current_stage: 'S1', payload: {}, created_at: 'a', updated_at: '2026-01-01' })
  type P = NonNullable<Awaited<ReturnType<typeof getProject>>>
  const withNote = (p: P, s: string, text: string): P => {
    const x = structuredClone(p) as unknown as { stages: Record<string, { note?: string }> }
    x.stages[s].note = text
    return x as unknown as P
  }
  const noteOf = (p: P, s: string) => (p as unknown as { stages: Record<string, { note?: string }> }).stages[s].note
  const p = (await getProject(W, 'p1'))!
  T.set('p1', { ...T.get('p1')!, payload: withNote(p, 'S1', '휴대폰 긴 글') as unknown as Obj, updated_at: '2026-01-02' })
  const lost: string[] = []
  const saved = await saveProject(withNote(p, 'S1', '이 화면 글'), (t) => void lost.push(...t))
  check('K1 같은 칸이면 이 화면 글로 저장하고 그쪽 글을 돌려준다', noteOf(saved, 'S1') === '이 화면 글' && lost.includes('휴대폰 긴 글'), lost)
  const held = (await getProject(W, 'p1'))!
  T.set('p1', { ...T.get('p1')!, payload: withNote(held, 'S2', '휴대폰 S2') as unknown as Obj, updated_at: '2026-01-03' })
  await getProject(W, 'p1')
  const s2 = await saveProject(withNote(held, 'S3', '이 화면 S3'))
  check('K2 다른 화면이 새로 읽은 뒤에도 옛 판에서 고친 것만 얹는다', noteOf(s2, 'S2') === '휴대폰 S2' && noteOf(s2, 'S3') === '이 화면 S3', { s2: noteOf(s2, 'S2') })
}

/* Q — 두 번째 독립 검토에서 재현된 것: 앞 저장이 끝나기 전에 이어 누른 고침 */
{
  const st = (r: ClientOpsRecord) => r.services.policyFund?.status
  for (const [a, b, c] of [['in_progress', 'done', 'in_progress'], ['in_progress', 'waiting_client', 'in_progress'], ['not_started', 'in_progress', 'not_started']] as const) {
    let v0 = await fresh('잘못 누름')
    await saveClient(withService(v0, 'policyFund', { status: a }))
    v0 = (await listClients(W)).find((r) => r.id === v0.id)!
    const x = withService(v0, 'policyFund', { status: b })
    const y = withService(x, 'policyFund', { status: c })
    const [, last] = await Promise.all([saveClient(x), saveClient(y)])
    const d = stored(v0.id)
    check(`Q1 업무 ${a} → ${b} → 바로 ${c} — 마지막에 누른 것이 남는다`, st(d) === c && st(last) === c && !d.services.policyFund?.completedAt, { s: st(d), c: d.services.policyFund?.completedAt })
  }
  const kinds: [string, (r: ClientOpsRecord) => ClientOpsRecord, (r: ClientOpsRecord) => ClientOpsRecord][] = [
    ['영업 단계', (r) => withSalesStage(r, 'closing'), (r) => withSalesStage(r, 'm1done')],
    ['서류 받음', (r) => withDocument(r, REPORT, { received: true }), (r) => withDocument(r, REPORT, { received: false })],
  ]
  for (const [name, one, back] of kinds) {
    let v0 = await fresh('되돌림')
    await saveClient(withSalesStage(v0, 'm1done'))
    v0 = (await listClients(W)).find((r) => r.id === v0.id)!
    const x = one(v0)
    const y = back(x)
    await Promise.all([saveClient(x), saveClient(y)])
    const d = stored(v0.id)
    check(`Q2 ${name} — 누르자마자 되돌린 것이 남는다`, salesStageOf(d) === 'm1done' && !d.documents[REPORT]?.received, { s: salesStageOf(d) })
  }
  // 표시가 끊긴 기록(칸을 새로 만들어 넘기는 곳)도
  let v0 = await fresh('표시 없음')
  await saveClient(withService(v0, 'policyFund', { status: 'in_progress' }))
  v0 = (await listClients(W)).find((r) => r.id === v0.id)!
  const x = withService(v0, 'policyFund', { status: 'done' })
  const y = JSON.parse(JSON.stringify(withService(x, 'policyFund', { status: 'in_progress' }))) as ClientOpsRecord
  await Promise.all([saveClient(x), saveClient(y)])
  check('Q3 표시가 끊긴 기록도 활동 기록으로 알아본다', st(stored(v0.id)) === 'in_progress', st(stored(v0.id)))
}
{
  const v1 = await saveClient(withSalesStage(await fresh('휴대폰 끼어듦'), 'm1sched'))
  await phone('operations_clients', v1.id, (p) => ({ ...p, contactPhone: '010-9999-0000' }))
  const x = withService(v1, 'policyFund', { status: 'in_progress' })
  const y = withService(x, 'venture', { status: 'done' })
  const [, last] = await Promise.all([saveClient(x), saveClient(y)])
  const d = stored(v1.id)
  check('Q4 잇달아 둘을 고쳐도 그 사이 휴대폰에서 고친 연락처가 남는다', d.contactPhone === '010-9999-0000' && last.contactPhone === '010-9999-0000' && d.services.policyFund?.status === 'in_progress' && d.services.venture?.status === 'done', { p: d.contactPhone })
}
{
  // 앞 저장이 실패했으면 다음 저장이 그 고침까지
  const v1 = await saveClient(withSalesStage(await fresh('앞 저장 실패'), 'm1sched'))
  const x = { ...v1, industry: '금속' }
  ctl.failNext = 1
  await saveClient(x).catch(() => undefined)
  await saveClient({ ...x, contactName: '김' })
  const d = stored(v1.id)
  check('Q5 앞 저장이 실패했으면 다음 저장이 그 고침까지 싣는다', d.industry === '금속' && d.contactName === '김', { i: d.industry, c: d.contactName })
  // 그 뒤 고친 것을 예전 기록 그대로 되돌리기 · 같은 기록 두 번 저장
  const before = { ...stored(v1.id) }
  const b1 = await saveClient(before)
  const c1 = await saveClient({ ...before, contactName: '박' })
  await saveClient(before)
  check('Q6 앞에 넘긴 기록을 그대로 다시 넘기면 그때로 되돌린다', stored(v1.id).contactName === '김', { b: b1.contactName, c: c1.contactName, d: stored(v1.id).contactName })
  const two = { ...stored(v1.id), contactName: '최' }
  await Promise.all([saveClient(two), saveClient(two)])
  check('Q7 같은 것을 두 번 눌러도 그대로', stored(v1.id).contactName === '최')
}
{
  tableOf('module_data').clear()
  await listRows(W, 'homepage', 'sites')
  const doc = (ids: string[]) => ({ doc: { title: '첫 제목', blocks: ids.map((id) => ({ id, t: id })) } })
  const made = await saveRowChecked(W, 'homepage', 'sites', { data: doc(['b1', 'b2', 'b3']) })
  const r = await saveRowChecked(W, 'homepage', 'sites', { id: made.id, data: doc(['b3', 'b1']) })
  const ids = ((r.data.doc as { blocks: { id: string }[] }).blocks ?? []).map((b) => b.id).join('')
  check('Q8 새로 만든 줄에서 지운 칸이 되살아나지 않는다 · 덮인 내용 보관 0', ids === 'b3b1' && tableOf('module_data').size === 1, { ids, n: tableOf('module_data').size })
  // 답을 못 받은 첫 저장 뒤 지우고 다시 저장
  ctl.loseNext = 1
  const log = (ids2: string[], fee: number) => ({ log: ids2.map((id) => ({ id })), fee })
  await saveRowChecked(W, 'employment', 'companies', { id: 'emp_co:c9', clientId: 'c9', data: log(['a', 'b'], 5) }).catch(() => undefined)
  const again = await saveRowChecked(W, 'employment', 'companies', { id: 'emp_co:c9', clientId: 'c9', data: log(['a'], 7) })
  check('Q9 답을 못 받은 첫 저장 뒤 지운 줄 — 되살아나지 않는다 · 다른 기기 알림 0', (again.data.log as unknown[]).length === 1 && again.data.fee === 7 && tableOf('module_data').size === 2, again.data)
  // 고쳐 저장도 — 답을 못 받았으면 내 것으로 알아본다
  ctl.loseNext = 1
  await saveRowChecked(W, 'employment', 'companies', { id: 'emp_co:c9', clientId: 'c9', data: log(['a', 'c'], 7) }).catch(() => undefined)
  const third = await saveRowChecked(W, 'employment', 'companies', { id: 'emp_co:c9', clientId: 'c9', data: log(['a'], 9) })
  check('Q10 답을 못 받은 고침도 — 보관 · 알림 없이 이어 고친다', (third.data.log as unknown[]).length === 1 && third.data.fee === 9 && tableOf('module_data').size === 2, { d: third.data, n: tableOf('module_data').size })
}
{
  tableOf('consulting_projects').set('q1', { id: 'q1', workspace_id: W, client_id: 'c1', title: 't', status: 'active', current_stage: 'S1', payload: {}, created_at: 'a', updated_at: '2026-01-01' })
  const p = (await getProject(W, 'q1'))!
  const k = Object.keys(p.factsheet)[0]
  const set = (x: typeof p, patch: Obj, at: string): typeof p => ({ ...x, factsheet: { ...x.factsheet, [k]: { ...x.factsheet[k], ...patch, updatedAt: at } } })
  const lost: string[] = []
  const a = set(p, { value: '12명' }, '2026-12-29T01:00:00.000Z')
  const b = set(a, { value: '15명', source: '4대보험 명부' }, '2026-12-29T01:00:01.200Z')
  await Promise.all([saveProject(a, (t) => void lost.push(...t)), saveProject(b, (t) => void lost.push(...t))])
  const f = (await getProject(W, 'q1'))!.factsheet[k]
  check('Q11 컨설팅 프로젝트 — 겹친 내 저장을 다른 기기 글로 알리지 않는다', lost.length === 0 && f.value === '15명' && f.source === '4대보험 명부', { lost, f })
  const mine = (await getProject(W, 'q1'))!
  await phone('consulting_projects', 'q1', (x) => {
    const fs = (x.factsheet ?? {}) as Record<string, Obj>
    return { ...x, factsheet: { ...fs, [k]: { ...fs[k], source: '휴대폰에서 고친 출처', updatedAt: '2026-12-29T02:00:00.000Z' } } }
  })
  await saveProject(set(mine, { value: '20명' }, '2026-12-29T02:00:05.000Z'), (t) => void lost.push(...t))
  const g = (await getProject(W, 'q1'))!.factsheet[k]
  check('Q12 다른 칸만 고쳤으면 알리지 않는다(저장한 때는 글이 아니다) · 둘 다 남는다', lost.length === 0 && g.value === '20명' && g.source === '휴대폰에서 고친 출처', { lost, g })
}

/* R — 세 번째 독립 검토에서 재현된 것: 휴대폰 고침이 합쳐진 뒤 · 답을 못 받은 뒤 */
{
  const phoneRec = async (id: string, f: (r: ClientOpsRecord) => ClientOpsRecord) => {
    const { id: _i, workspaceId: _w, companyName: _c, updatedAt: _u, status, ...payload } = f(stored(id))
    await getSupabaseClient().from('operations_clients').update({ id, payload, status } as Obj).eq('id', id)
  }
  // 휴대폰 고침(활동 기록이 남는다)이 합쳐진 뒤 — 그때 읽은 기록으로 늦게 끝난 서류 올리기
  const v1 = await saveClient({ ...(await fresh('휴대폰 뒤 늦은 저장')), industry: '제조' })
  await phoneRec(v1.id, (r) => withService(r, 'venture', { status: 'in_progress' }))
  const v2 = await saveClient({ ...v1, contactName: '김' })
  await saveClient({ ...v2, notes_list: [note('m', '올리는 사이 적은 메모')], industry: '건설' })
  await saveClient(withDocument(v2, REPORT, file('a.pdf', 'x')))
  let d = stored(v1.id)
  check('R1 휴대폰 고침이 합쳐진 뒤에도 — 늦게 끝난 저장이 그 사이 적은 메모 · 업종을 지우지 않는다', d.notes_list.length === 1 && d.industry === '건설' && d.documents[REPORT]?.fileName === 'a.pdf' && d.services.venture?.status === 'in_progress', { n: d.notes_list.length, i: d.industry })
  await saveClient(withSalesStage(v2, 'm1done'))
  d = stored(v1.id)
  check('R2 예전 기록으로 영업 단계를 옮겨도', d.notes_list.length === 1 && salesStageOf(d) === 'm1done' && d.industry === '건설', { n: d.notes_list.length, s: salesStageOf(d) })

  // editClient 뒤 같은 기록을 그대로 한 번 더 넘김
  const e1 = await saveClient({ ...(await fresh('같은 기록 다시')), industry: '제조' })
  const X = { ...e1, contactName: '김' }
  await saveClient(X)
  await editClient(W, e1.id, (r) => ({ ...r, nextAction: '2차 미팅', nextActionDueDate: '2027-01-05' }))
  await saveClient(X)
  check('R3 그 사이 다른 창이 잡은 약속을 되돌리지 않는다', stored(e1.id).contactName === '김' && String(tableOf('operations_clients').get(e1.id)!.next_action) === '2차 미팅', tableOf('operations_clients').get(e1.id)!.next_action)

  // 업체 화면 — 글자마다 저장(앞 저장이 도는 사이 친 글자는 이어서 · 화면이 하는 그대로)
  const t1 = await saveClient({ ...(await fresh('글자마다 저장')), industry: '제조' })
  await phone('operations_clients', t1.id, (p) => ({ ...p, contactPhone: '010-1111-1111' }))
  let screen = t1
  let latest = t1
  let loop: Promise<void> | null = null
  const commit = (next: ClientOpsRecord) => {
    latest = next
    screen = next
    loop ??= (async () => {
      await Promise.resolve()
      for (;;) {
        const target = latest
        const saved = await saveClient(target)
        if (latest === target) {
          latest = saved
          screen = saved
          break
        }
      }
      loop = null
    })()
  }
  ctl.delay = 12
  for (const word of ['간', '간판', '간판 제', '간판 제작', '간판 제작업']) {
    commit({ ...screen, businessItem: word })
    await new Promise((r) => setTimeout(r, 21))
  }
  while (loop) await loop
  ctl.delay = 0
  d = stored(t1.id)
  check('R4 글자마다 저장하는 동안에도 휴대폰에서 고친 연락처가 남는다', d.contactPhone === '010-1111-1111' && d.businessItem === '간판 제작업', { p: d.contactPhone, b: d.businessItem })

  // 답을 못 받은 저장 — 서버에는 들어갔다
  const st = () => stored(a0.id).services.policyFund?.status
  const a0 = await saveClient(withService(await fresh('답 못 받음'), 'policyFund', { status: 'in_progress' }))
  const x = withService(a0, 'policyFund', { status: 'done' })
  ctl.loseNext = 1
  await saveClient(x).catch(() => undefined)
  const wasDone = st()
  await saveClient(withService(x, 'policyFund', { status: 'in_progress' }))
  check('R5 답을 못 받은 뒤 되돌린 것이 남는다', wasDone === 'done' && st() === 'in_progress', { wasDone, now: st() })
  const typed = { ...stored(a0.id), industry: '제조' }
  ctl.loseNext = 1
  await saveClient(typed).catch(() => undefined)
  const more = await saveClient({ ...typed, industry: '제조업' }).catch((e: Error) => e.message)
  check('R6 답을 못 받은 뒤 같은 칸을 이어 적어도 내게 묻지 않는다', typeof more !== 'string' && stored(a0.id).industry === '제조업', more)
}
{
  tableOf('module_data').clear()
  const log = (ids: string[], fee: number) => ({ log: ids.map((id) => ({ id })), fee })
  const at = { id: 'emp_co:r7', clientId: 'r7' }
  const row = await saveRowChecked(W, 'employment', 'companies', { ...at, data: log(['a', 'b'], 1) })
  ctl.loseNext = 1
  await saveRowChecked(W, 'employment', 'companies', { ...at, data: log(['a', 'b', 'c'], 2), before: row.data }).catch(() => undefined)
  ctl.failNext = 1
  await saveRowChecked(W, 'employment', 'companies', { ...at, data: log(['a', 'b'], 3), before: row.data }).catch(() => undefined)
  const r = await saveRowChecked(W, 'employment', 'companies', { ...at, data: log(['a'], 4), before: row.data })
  check('R7 답 못 받음 → 끊김 → 저장 — 지운 줄이 되살아나지 않는다 · 보관 0', (r.data.log as unknown[]).length === 1 && tableOf('module_data').size === 1, { d: r.data, n: tableOf('module_data').size })
}
{
  const put = (id: string) => tableOf('consulting_projects').set(id, { id, workspace_id: W, client_id: `c${id}`, title: id, status: 'active', current_stage: 'S1', payload: {}, created_at: 'a', updated_at: '2026-01-01' })
  type P = NonNullable<Awaited<ReturnType<typeof getProject>>>
  const text = (p: P, s: 'S1' | 'S2', note2: string): P => ({ ...p, stages: { ...p.stages, [s]: { ...p.stages[s], note: note2 } } })
  put('r8')
  const p = (await getProject(W, 'r8'))!
  const lost: string[] = []
  const x = text(p, 'S1', '첫 글')
  ctl.delay = 20
  const first = saveProject(x, (t) => void lost.push(...t)).catch(() => 'lost')
  await new Promise((r) => setTimeout(r, 30))
  ctl.loseNext = 1
  const answer = await first
  ctl.delay = 0
  await saveProject(text(x, 'S1', '첫 글 이어서'), (t) => void lost.push(...t))
  check('R8 프로젝트 — 답을 못 받은 내 글을 다른 기기 글로 알리지 않는다', answer === 'lost' && lost.length === 0 && (await getProject(W, 'r8'))!.stages.S1.note === '첫 글 이어서', { answer, lost })
  put('r9')
  const q = (await getProject(W, 'r9'))!
  await phone('consulting_projects', 'r9', (o) => ({ ...o, stages: text(q, 'S2', '휴대폰에서 적은 글').stages }))
  const one = text(q, 'S1', 'A')
  const saved = await saveProject(one)
  const over = overStored(one, text(one, 'S2', '여기 글'), saved)
  check('R9 저장하는 사이 같은 칸을 적었으면 — 덮이는 휴대폰 글을 알려 준다', over.project.stages.S2.note === '여기 글' && over.theirs.join() === '휴대폰에서 적은 글', over.theirs)
}

/* D-1022 휴대폰 고침이 합쳐진 저장의 답을 못 받은 뒤 — 이 화면은 그 고침을 모른다. 모르는 것을 '지웠다' 로 읽지 않는다 */
for (const [label, edit] of [['이어 고침', (x: ClientOpsRecord) => ({ ...x, businessItem: '간판' })], ['같은 칸을 또 고침', (x: ClientOpsRecord) => ({ ...x, industry: '제조업' })], ['그대로 다시 누름', (x: ClientOpsRecord) => ({ ...x })]] as const) {
  const v0 = await fresh('합친 답')
  await phone('operations_clients', v0.id, (p) => ({ ...p, contactPhone: '010-1111-1111', notes_list: [note('ph', '휴대폰 메모')] }))
  const mine = { ...v0, industry: '제조' }
  Object.assign(ctl, { skip: 2, loseNext: 1 })
  const first = await saveClient(mine).then(() => '저장', () => '답 없음')
  const landed = stored(v0.id)
  await saveClient(edit(mine))
  const d = stored(v0.id)
  check(`R10 업체 — 휴대폰 고침과 합친 저장의 답을 못 받은 뒤 ${label} → 휴대폰 번호 · 메모가 남는다`, first === '답 없음' && landed.industry === '제조' && landed.contactPhone === '010-1111-1111' && d.contactPhone === '010-1111-1111' && d.notes_list?.length === 1 && d.industry === edit(mine).industry && d.businessItem === edit(mine).businessItem, { first, landed: [landed.industry, landed.contactPhone], phone: d.contactPhone, notes: d.notes_list?.length, industry: d.industry })
}
{
  const v0 = await fresh('다시 읽은 메모')
  const start = (await listClients(W)).find((r) => r.id === v0.id)!
  ctl.loseNext = 1
  await saveClient({ ...start, notes_list: [note('m', '적은 메모')] }).catch(() => undefined)
  const shown = (await listClients(W)).find((r) => r.id === v0.id)!
  await saveClient(withDocument(start, REPORT, file('a.pdf', 'w1/a.pdf')))
  const d = stored(v0.id)
  check('R11 업체 — 답은 못 받았지만 다시 읽어 보인 메모를, 메모 전에 연 서류 저장이 지우지 않는다', shown.notes_list?.length === 1 && d.notes_list?.length === 1 && d.documents[REPORT]?.fileName === 'a.pdf', { shown: shown.notes_list?.length, after: d.notes_list?.length })
}
{
  await listClients(W)
  const v0 = await fresh('다시 비운 번호')
  ctl.loseNext = 1
  await saveClient({ ...v0, industry: '제조' }).catch(() => undefined)
  await phone('operations_clients', v0.id, (p) => ({ ...p, contactPhone: '010-9' }))
  const shown = (await listClients(W)).find((r) => r.id === v0.id)!
  await phone('operations_clients', v0.id, (p) => ({ ...p, contactPhone: '' }))
  await saveClient({ ...shown, businessItem: '간판' })
  const d = stored(v0.id)
  check('R12 업체 — 휴대폰에서 다시 비운 번호를 다른 칸 저장이 되살리지 않는다', d.contactPhone === '' && d.industry === '제조' && d.businessItem === '간판', { phone: d.contactPhone, industry: d.industry, item: d.businessItem })
}
for (const [label, last] of [['이어 적음', '첫 글 이어서'], ['다시 저장', '첫 글']] as const) {
  const id = `r13-${last.length}`
  tableOf('consulting_projects').set(id, { id, workspace_id: W, client_id: 'c', title: 'A', status: 'active', current_stage: 'S1', payload: {}, created_at: 'a', updated_at: '2026-01-01' })
  const p = (await getProject(W, id))!
  const at = (x: typeof p, stage: 'S1' | 'S2', text: string) => ({ ...x, stages: { ...x.stages, [stage]: { ...x.stages[stage], note: text } } })
  await phone('consulting_projects', id, (o) => ({ ...o, stages: at(p, 'S2', '휴대폰에서 길게 적은 글').stages }))
  Object.assign(ctl, { skip: 1, loseNext: 1 })
  const mine = at(p, 'S1', '첫 글')
  const told: string[] = []
  const first = await saveProject(mine, (t) => void told.push(...t)).then(() => '저장', () => '답 없음')
  const landed = (await getProject(W, id))!.stages
  await saveProject(last === '첫 글' ? mine : at(mine, 'S1', last), (t) => void told.push(...t))
  const d = (await getProject(W, id))!.stages
  check(`R13 프로젝트 — 휴대폰 글과 합친 저장의 답을 못 받은 뒤 ${label} → 휴대폰 글이 남는다`, first === '답 없음' && landed.S1.note === '첫 글' && landed.S2.note === '휴대폰에서 길게 적은 글' && d.S2.note === '휴대폰에서 길게 적은 글' && d.S1.note === last && told.length === 0, { first, landed: [landed.S1.note, landed.S2.note], S1: d.S1.note, S2: d.S2.note, told })
}

/* S — D-1025 저장은 됐는데 답만 못 받은 것을 저장 함수가 스스로 확인한다 · 화면은 저장 전으로 */
const FEE = { kind: 'deposit' as const, label: '계약금', amount: 3_000_000, dueDate: '2026-12-31' }
const fees = (id: string) => stored(id).fees.map((f) => f.amount)
{
  lostWaits.ms = [0]
  const v0 = await fresh('에스')
  ctl.loseNext = 1
  const got = await saveClient(withNewFee(v0, FEE)).then((r) => r.fees.length, () => -1)
  check('S1 업체 — 답만 못 받았으면 다시 보고 저장된 것으로(못 했다고 하지 않는다)', got === 1 && fees(v0.id).length === 1, { got, fees: fees(v0.id) })
  ctl.failNext = 1
  const two = await saveClient(withNewFee(stored(v0.id), { ...FEE, label: '중도금' })).then((r) => r.fees.length, () => -1)
  check('S2 업체 — 닿지도 않았으면 한 번 더 보낸다(한 줄)', two === 2 && fees(v0.id).length === 2, { two })
  await phone('operations_clients', v0.id, (p) => ({ ...p, contactPhone: '010-2222-2222' }))
  const seen = (await listClients(W)).find((r) => r.id === v0.id)!
  ctl.failNext = 1
  const three = await saveClient({ ...seen, industry: '금속' }).then((r) => r.industry, () => '')
  check('S3 업체 — 다시 보내도 다른 기기 고침은 그대로', three === '금속' && stored(v0.id).contactPhone === '010-2222-2222' && fees(v0.id).length === 2)
}
{
  lostWaits.ms = []
  const v0 = await fresh('다시 누름')
  ctl.loseNext = 1
  const first = await saveClient(withNewFee(v0, FEE)).then(() => '저장', () => '답 없음')
  // 화면은 저장 전(v0)으로 되돌려 두었다 — 같은 금액으로 다시 [추가]
  const again = await saveClient(withNewFee(v0, FEE)).then((r) => r.fees.length, (e: Error) => e.name)
  check('S4 답을 못 받은 뒤 같은 것을 다시 눌러도 받을 돈은 한 줄 · 저장된 것으로 돌아온다', first === '답 없음' && again === 1 && fees(v0.id).length === 1, { again, fees: fees(v0.id) })
}
{
  const v0 = await fresh('고쳐 다시 누름')
  ctl.loseNext = 1
  await saveClient(withNewFee(v0, FEE)).catch(() => undefined)
  const err = await saveClient(withNewFee(v0, { ...FEE, amount: 5_000_000 })).then(() => null, (e: unknown) => e)
  check('S5 금액을 고쳐 다시 누르면 — 넣지 않고 앞의 것이 저장돼 있다고 알려 준다', err instanceof LateSavedError && fees(v0.id).join() === '3000000', { fees: fees(v0.id) })
  const next = await saveClient(withNewFee((await listClients(W)).find((r) => r.id === v0.id)!, { ...FEE, amount: 5_000_000 }))
  check('S6 보고 나서 누르면 들어간다', next.fees.length === 2)
}
{
  const v0 = await fresh('두 화면')
  ctl.loseNext = 1
  await saveClient(withNewFee(v0, FEE)).catch(() => undefined)
  await listClients(W) // 다른 화면이 새 판을 읽었다
  await saveClient(withNewFee(v0, FEE))
  check('S7 그 사이 다른 화면이 새로 읽었어도 한 줄', fees(v0.id).length === 1, fees(v0.id))
}
{
  lostWaits.ms = [0]
  tableOf('module_data').clear()
  ctl.loseNext = 1
  const row = await saveRowChecked(W, 'employment', 'companies', { id: 'emp_co:s8', clientId: 's8', data: { fee: 5 } }).then((r) => r.data.fee, () => null)
  check('S8 모듈 기록 — 답만 못 받았으면 저장된 것으로', row === 5 && tableOf('module_data').size === 1)
  const post = { body: '첫 글', topic: '주제' } as unknown as Parameters<typeof saveThreadPost>[1]
  lostWaits.ms = []
  tableOf('module_data').clear()
  ctl.loseNext = 1
  const p1 = await saveThreadPost(W, post).then(() => '저장', () => '답 없음')
  await saveThreadPost(W, post)
  check('S9 스레드 글 — 답을 못 받고 다시 저장해도 한 편', p1 === '답 없음' && tableOf('module_data').size === 1, tableOf('module_data').size)
  tableOf('module_data').clear()
  ctl.loseNext = 1
  const idea = { topic: '가지급금 정리', key: 'k1' } as unknown as Parameters<typeof saveIdea>[1]
  const i1 = await saveIdea(W, idea).then(() => '저장', () => '답 없음')
  const i2 = await saveIdea(W, idea)
  check('D1074 담은 주제 — 답을 못 받고 [콘텐츠에 담기] 를 다시 눌러도 한 줄 · 돌려받은 번호가 그 줄', i1 === '답 없음' && tableOf('module_data').size === 1 && tableOf('module_data').has(i2.id), [...tableOf('module_data').keys()])
  const news = { linkId: 'l1', category: 'progress' as const, title: '진행 소식', body: '접수했습니다', customerActionRequired: false }
  ctl.loseNext = 1
  await publishUpdate(W, news).catch(() => undefined)
  await publishUpdate(W, news)
  ctl.loseNext = 1
  const ask = { linkId: 'l1', operationsClientId: 'c1', documentType: 'x', title: '사업자등록증', customerNote: '' }
  await requestDocument(W, ask).catch(() => undefined)
  await requestDocument(W, ask)
  check('S10 고객 화면 — 답을 못 받고 다시 눌러도 소식 · 서류 요청은 하나씩', tableOf('portal_updates').size === 1 && tableOf('portal_documents').size === 1, [tableOf('portal_updates').size, tableOf('portal_documents').size])
  __forgetUnsure()
}
{
  const v0 = await fresh('화면')
  const typed = { ...v0, industry: '제조' }
  const pressed = withNewFee(typed, FEE)
  const more = { ...pressed, businessItem: '간판' }
  const tries: CommitTry[] = [
    { before: v0, after: typed, typed: true },
    { before: typed, after: pressed, typed: false },
    { before: pressed, after: more, typed: true },
  ]
  const off = withoutFailed(more, tries, true)
  check('S11 끊겼을 때 — 단추로 넣은 돈은 걷어 내고 적던 글은 남긴다', off.kept && off.record.fees.length === 0 && off.record.industry === '제조' && off.record.businessItem === '간판')
  const no = withoutFailed(more, tries, false)
  check('S12 거절됐을 때 — 저장 전 그대로', !no.kept && no.record === v0)
  const phoneSide = normalizeClientOps({ ...v0, contactPhone: '010-3', industry: '제조' })
  const kept = keptOnto(v0, off.record, phoneSide)
  check('S13 연결되면 — 새로 읽은 것 위에 적던 글만 얹는다', kept.left && kept.record.contactPhone === '010-3' && kept.record.businessItem === '간판' && kept.record.fees.length === 0)
  const landed = normalizeClientOps(pressed)
  check('S14 답만 못 받았던 것인지 안다', alreadyIn(tries[1], landed) && !alreadyIn(tries[1], v0))
}
{
  const t = tableOf('operations_clients')
  const WM = 'ws-many'
  const { id: _i, workspace_id: _w, ...base } = [...t.values()][0] as Record<string, unknown>
  for (let i = 0; i < 2300; i += 1) {
    const id = `m${String(i * 7919 % 100000).padStart(6, '0')}`
    t.set(id, { ...base, id, workspace_id: WM, company_name: `많은 업체 ${i}`, updated_at: new Date(Date.UTC(2026, 0, 1) + i * 60_000).toISOString() } as never)
  }
  const list = await listClients(WM)
  const names = new Set(list.map((r) => r.companyName))
  check('S15 업체 2,300곳 — 빠지는 곳 없이 모두 · 겹침 0 · 최근에 고친 순서 그대로', list.length === 2300 && names.size === 2300 && list.every((r, i) => !i || list[i - 1].updatedAt >= r.updatedAt), [list.length, names.size])
}

/* ------------------------------------------------------------------ */
/* D-1025 독립 검토에서 나온 것                                            */
/* ------------------------------------------------------------------ */
{
  const WR = 'ws-review'
  const rowOf = (id: string) => tableOf('operations_clients').get(id) as Record<string, unknown>
  const now = async (id: string) => (await listClients(WR)).find((r) => r.id === id) as ClientOpsRecord
  const phone = async (table: string, id: string, f: (p: Record<string, unknown>) => Record<string, unknown>) => {
    const r = tableOf(table).get(id) as Record<string, unknown>
    await getSupabaseClient().from(table).update({ payload: f(r.payload as Record<string, unknown>) } as never).eq('id', id)
  }
  const waits = lostWaits.ms
  lostWaits.ms = []

  // 1 — 남겨 둔 글 ↔ 다른 기기가 같은 칸을 다르게
  const a0 = await createClient(WR, { companyName: '검토 하나' })
  const typed = { ...a0, notes: 'PC 메모' }
  await phone('operations_clients', a0.id, (p) => ({ ...p, notes: '휴대폰에서 길게 적은 상담 메모', industry: '제조' }))
  const clash = keptOnto(a0, typed, await now(a0.id))
  check('R1 남겨 둔 글이 다른 기기 글과 같은 칸이면 — 덮지 않고 묻는다', clash.conflicts.length === 1 && clash.record.notes === '휴대폰에서 길게 적은 상담 메모' && clash.record.industry === '제조', JSON.stringify(clash.conflicts))
  const news: string[] = []
  const stop = onClientSaveNews((n) => news.push(n.kind))
  askClientConflict(await now(a0.id), typed, clash.record, clash.conflicts)
  stop()
  check('R2 고르기 판으로 간다', news.join() === 'conflict')
  // 답만 못 받았고 그 뒤 휴대폰이 이어 적었다 — 내 글은 이미 들어 있다
  const u0 = await createClient(WR, { companyName: '검토 둘' })
  const first = { ...u0, notes: '첫 줄' }
  ctl.loseNext = 1
  await saveClient(first).catch(() => 0)
  await phone('operations_clients', u0.id, (p) => ({ ...p, notes: '첫 줄 + 휴대폰에서 이어 적음' }))
  const landed = keptOnto(u0, first, await now(u0.id))
  check('R3 이미 들어간 내 글을 다른 기기가 이어 적었으면 — 그대로(예전 글로 되돌리지 않는다)', !landed.left && landed.conflicts.length === 0 && landed.record.notes === '첫 줄 + 휴대폰에서 이어 적음')
  const n0 = await createClient(WR, { companyName: '검토 셋' })
  await phone('operations_clients', n0.id, (p) => ({ ...p, contactPhone: '010-1234-5678' }))
  check('R4 번호 · 숫자는 앞머리가 같아도 다른 값 — 묻는다', keptOnto(n0, { ...n0, contactPhone: '010-1234' }, await now(n0.id)).conflicts.length === 1)

  // 3 — 답을 못 받고, 그 사이 목록을 다시 읽고, 금액을 고쳐 다시 누름
  const f0 = await createClient(WR, { companyName: '검토 넷' })
  const fee = { kind: 'deposit' as const, label: '계약금', amount: 3_000_000, dueDate: '2026-12-31' }
  ctl.loseNext = 1
  await saveClient(withNewFee(f0, fee)).catch(() => 0)
  await listClients(WR)
  const late = await saveClient(withNewFee(f0, { ...fee, amount: 5_000_000 })).then(() => '저장', (e: unknown) => (e instanceof LateSavedError ? '먼저 저장된 것' : String(e)))
  check('R5 답을 못 받은 돈을 고쳐 다시 눌러도 — 목록을 사이에 읽었어도 두 줄이 되지 않는다', late === '먼저 저장된 것' && ((rowOf(f0.id).payload as { fees: unknown[] }).fees.length === 1), late)

  // 5 — 못 들어간 칸은 다음 저장의 '고치기 전' 을 저장된 내용으로 두면 같이 들어간다
  await saveRowChecked(WR, 'employment', 'employees', { id: 'er1', clientId: 'c', data: { a: 1, b: 1, c: 1 } })
  await listRows(WR, 'employment', 'employees')
  ctl.failNext = 1
  await saveRowChecked(WR, 'employment', 'employees', { id: 'er1', clientId: 'c', data: { a: 2, b: 1, c: 1 }, before: { a: 1, b: 1, c: 1 } }).catch(() => 0)
  await phone('module_data', 'er1', (p) => ({ ...p, c: 9 }))
  const row = await saveRowChecked(WR, 'employment', 'employees', { id: 'er1', clientId: 'c', data: { a: 2, b: 5, c: 1 }, before: { a: 1, b: 1, c: 1 } })
  check('R6 앞서 못 들어간 칸도 다음 저장에 같이 · 다른 기기 칸은 그대로', JSON.stringify(row.data) === JSON.stringify({ a: 2, b: 5, c: 9 }), JSON.stringify(row.data))

  // 10 — 답을 못 받은 할 일을 고쳐 다시
  const mine = () => [...tableOf('ops_journal_entries').values()].filter((r) => (r as Record<string, unknown>).workspace_id === WR) as Record<string, unknown>[]
  const todo = { entryType: 'follow_up' as const, entryDate: '2026-12-29', content: '전화', clientId: null, dueDate: '2026-12-30' }
  ctl.loseNext = 1
  await createJournalEntry(WR, 'u1', { ...todo, draftId: 'draft-1' }).catch(() => 0)
  await createJournalEntry(WR, 'u1', { ...todo, content: '오후 3시 전화', dueDate: '2026-12-31', draftId: 'draft-1' })
  check('R7 답을 못 받은 할 일을 고쳐 다시 넣으면 — 그 줄을 고친다(한 줄)', mine().length === 1 && mine()[0].content === '오후 3시 전화' && mine()[0].due_date === '2026-12-31', JSON.stringify(mine().map((r) => r.content)))
  await createJournalEntry(WR, 'u1', { ...todo, content: '견적서 보내기', draftId: 'draft-2' })
  ctl.failNext = 1
  await createJournalEntry(WR, 'u1', { ...todo, content: '서류 받기', draftId: 'draft-3' }).catch(() => 0)
  await createJournalEntry(WR, 'u1', { ...todo, content: '서류 받기(2부)', draftId: 'draft-3' })
  check('R8 다른 할 일은 새 줄 · 정말 안 들어간 것은 고친 글로 한 줄', mine().map((r) => r.content).sort().join() === ['견적서 보내기', '서류 받기(2부)', '오후 3시 전화'].sort().join(), JSON.stringify(mine().map((r) => r.content)))
  lostWaits.ms = waits

  // 7 — 연달아 고친 것이 모두 실패하면 마지막으로 저장된 기록으로
  const book = savedBook<{ id: string; v: number }>()
  book.start({ id: 'x', v: 0 })
  book.start({ id: 'x', v: 1 })
  check('R9 연달아 고친 둘이 모두 실패 — 둘 다 저장된 기록으로', book.back('x')?.v === 0 && book.back('x')?.v === 0 && book.back('x') === undefined)
  book.start({ id: 'x', v: 0 })
  book.start({ id: 'x', v: 1 })
  book.done({ id: 'x', v: 10 })
  check('R10 앞의 것은 저장되고 뒤의 것만 실패 — 앞의 것이 저장된 기록으로', book.back('x')?.v === 10)

  // 답이 오지 않는 통신
  const keep = { ...patience }
  patience.ms = 40
  const hang: typeof fetch = (_u, init) => new Promise((_r, no) => init?.signal?.addEventListener('abort', () => no(new DOMException('aborted', 'AbortError'))))
  const err = await withPatience(hang)('https://x.test/rest/v1/operations_clients', { method: 'POST', body: '{}' }).then(() => null, (e: Error) => e)
  check('R11 답이 오지 않으면 접고 답을 못 받은 것으로 친다', !!err && answerLost(err) && errorText(err, '-') === OFFLINE_TEXT, String(err))
  check('R12 파일 올리기 · 로그인은 건드리지 않는다 · 긴 글은 더 기다린다', waitFor('https://x.test/storage/v1/object/a') === 0 && waitFor('https://x.test/auth/v1/token') === 0 && waitFor('https://x.test/rest/v1/a', { body: 'x'.repeat(1024 * 100) }) > patience.ms)
  Object.assign(patience, keep)
}

/* D-1085 목록을 부를 때마다 처음부터 받지 않는다 — 그래도 늘 지금 서버와 같다 */
{
  clearShelves()
  const WS = 'ws-shelf'
  const J = 'ops_journal_entries'
  const C = 'operations_clients'
  const jt = tableOf(J)
  const ct = tableOf(C)
  const at = (n: number) => new Date(Date.UTC(2026, 0, 1) + n * 3_600_000).toISOString()
  for (let i = 0; i < 2600; i += 1) {
    const id = `s${String((i * 7919) % 2600).padStart(5, '0')}`
    jt.set(id, { id, workspace_id: WS, owner_id: 'u1', entry_date: at(i).slice(0, 10), entry_type: 'note', content: `줄 ${i}`, client_id: null, completed: false, created_at: at(i), updated_at: at(i) })
  }
  for (let i = 0; i < 40; i += 1) ct.set(`sc${i}`, { id: `sc${i}`, workspace_id: WS, company_name: `업체 ${i}`, status: 'active', payload: { contactName: '처음', fees: [] }, created_at: at(i), updated_at: at(i) })
  const serverJ = () =>
    [...jt.values()]
      .filter((r) => r.workspace_id === WS)
      .sort((a, b) => String(b.entry_date).localeCompare(String(a.entry_date)) || String(b.created_at).localeCompare(String(a.created_at)))
      .map((r) => `${r.id}:${r.content}:${r.completed}`)
      .join('|')
  const gotJ = async () => (await listJournal(WS)).map((e) => `${e.id}:${e.content}:${e.completed}`).join('|')
  const from = () => seen.length
  const rowsSince = (n: number, table: string) => seen.slice(n).filter((s) => s.table === table && s.op === 'select')
  const sum = (l: { rows: number }[]) => l.reduce((n, s) => n + s.rows, 0)

  let n = from()
  check('D1 1,000줄이 넘어도 끝까지 · 예전과 같은 차례', (await gotJ()) === serverJ() && sum(rowsSince(n, J)) === 2600)
  n = from()
  check('D2 다시 부르면 바뀐 줄만 — 아무것도 안 바뀌었으면 거의 안 받는다', (await gotJ()) === serverJ() && sum(rowsSince(n, J)) < 10 && rowsSince(n, J).length === 2, rowsSince(n, J))
  const made = await createJournalEntry(WS, 'u1', { content: '새로 적은 할 일', entryType: 'follow_up', dueDate: '2027-01-05' })
  n = from()
  check('D3 내가 적은 줄이 바로 보인다', (await listJournal(WS)).some((e) => e.id === made.id) && (await gotJ()) === serverJ() && sum(rowsSince(n, J)) < 10)
  await getSupabaseClient().from(J).update({ id: 's00007', completed: true } as never).eq('id', 's00007')
  check('D4 다른 기기에서 고친 오래된 줄도', (await gotJ()) === serverJ() && (await listJournal(WS)).find((e) => e.id === 's00007')?.completed === true)
  jt.delete('s00100')
  n = from()
  check('D5 다른 기기에서 지운 줄은 빠진다 — 수가 안 맞으면 처음부터', (await gotJ()) === serverJ() && sum(rowsSince(n, J)) > 2000)
  jt.delete('s00101')
  await getSupabaseClient().from(J).insert({ id: 'znew', workspace_id: WS, owner_id: 'u1', entry_date: '2026-01-05', entry_type: 'note', content: '하나 지우고 하나 넣기', completed: false } as never)
  check('D6 하나 지우고 하나 넣어 수가 같아도', (await gotJ()) === serverJ())
  ctl.count = false
  check('D7 몇 줄인지 못 들었으면 늘 처음부터(밀리지 않게 번호 차례로)', (await gotJ()) === serverJ())
  ctl.count = true

  // 한꺼번에 여럿이
  n = from()
  ctl.delay = 5
  const [a, b, c] = await Promise.all([listClients(WS), listClients(WS), listClients(WS)])
  check('D8 같은 순간 셋이 불러도 한 번만 받는다 · 받은 기록은 저마다 따로', rowsSince(n, C).length === 1 && a.length === 40 && a[0] !== b[0] && b[0].fees !== c[0].fees, rowsSince(n, C))
  a[0].contactName = '화면이 고치다 만 것'
  a[0].fees.push({ id: 'x' } as never)
  check('D9 화면이 고치다 만 것이 다음 읽기에 섞이지 않는다', (await listClients(WS)).every((r) => r.contactName === '처음' && r.fees.length === 0))
  ctl.delay = 0
  ctl.slow = 80 // 서버는 저장 전 것을 읽었는데 답이 늦게 온다
  const early = listClients(WS)
  await new Promise((r) => setTimeout(r, 5))
  ctl.slow = 0
  await saveClient({ ...b.find((r) => r.id === 'sc3')!, contactName: '방금 저장' })
  check('D10 저장하기 전에 떠난 읽기를 저장한 뒤에 이어 쓰지 않는다', (await listClients(WS)).find((r) => r.id === 'sc3')?.contactName === '방금 저장')
  check('D10b 앞서 떠난 읽기는 그때 것', (await early).find((r) => r.id === 'sc3')?.contactName === '처음')
  check('D11 늦게 온 옛 답이 새 답을 덮지 않는다', (await listClients(WS)).find((r) => r.id === 'sc3')?.contactName === '방금 저장')
  n = from()
  await listClients(WS)
  check('D12 업체도 바뀐 곳만', sum(rowsSince(n, C)) <= 2, rowsSince(n, C))
  check('D13 고친 차례(최근 고친 곳 먼저) 그대로', (await listClients(WS))[0].id === 'sc3')
  ctl.delay = 0

  // 사람 · 작업공간이 바뀌면
  for (const r of [...jt.values()].filter((x) => x.workspace_id === WS).slice(0, 2400)) r.workspace_id = 'ws-other'
  check('D14 다른 작업공간 · 다른 사람 것을 섞지 않는다', (await listJournal('ws-other')).length === 2400 && (await gotJ()) === serverJ())
  n = from()
  ctl.user = 'u2'
  await listJournal('ws-other')
  check('D15 사람이 바뀌면 처음부터', sum(rowsSince(n, J)) === 2400)
  ctl.user = ''
  n = from()
  await listJournal('ws-other')
  await listJournal('ws-other')
  check('D16 누구인지 모르면 들고 있지 않는다', sum(rowsSince(n, J)) === 4800)
  ctl.user = 'u1'
  await listJournal('ws-other')
  ctl.failNext = 2
  const lost = await listJournal('ws-other').then(() => null, (e: unknown) => e)
  check('D17 못 읽었으면 못 읽었다고(들고 있던 것으로 답하지 않는다) · 그 다음은 예전처럼', !!lost && (await listJournal('ws-other')).length === 2400)
  ctl.failNext = 0

  // 쪽을 받는 사이 줄이 끼어들면
  clearShelves()
  ctl.delay = 4
  const reading = listJournal('ws-other')
  await new Promise((r) => setTimeout(r, 6))
  jt.set('s00000a', { id: 's00000a', workspace_id: 'ws-other', owner_id: 'u1', entry_date: '2026-02-01', entry_type: 'note', content: '받는 사이 들어온 줄', completed: false, created_at: at(1), updated_at: at(9000) })
  const ids = (await reading).map((e) => e.id)
  ctl.delay = 0
  check('D18 받는 사이 줄이 끼어들어도 빠지는 줄 0 · 두 번 0', ids.length === new Set(ids).size && [...jt.values()].filter((r) => r.workspace_id === 'ws-other' && r.id !== 's00000a').every((r) => ids.includes(r.id)))
  clearShelves()

  check('D19 표를 고치는 요청만 표시한다', tableWritten('https://x.supabase.co/rest/v1/operations_clients?id=eq.1', 'PATCH') === 'operations_clients' && tableWritten('https://x.supabase.co/rest/v1/operations_clients?select=*', 'GET') === '' && tableWritten('https://x.supabase.co/rest/v1/rpc/my_os_access', 'POST') === '' && tableWritten('https://x.supabase.co/storage/v1/object/a', 'POST') === '' && tableWritten('https://x.supabase.co/rest/v1/operations_clients', 'HEAD') === '')
}

// ── D-1093 읽은 판 사본은 늘 마지막에 읽은 것 · 번호 없는 옛 줄도 늘 같은 번호(다른 기기 고침과 합칠 때 거짓 겹침 · 두 줄 0)
{
  __forgetClientSnapshots()
  clearShelves()
  const ws = 'w-1093'
  const ct = tableOf('operations_clients')
  const at = '2026-01-01T00:00:00.000Z'
  for (let i = 0; i < 12; i += 1)
    ct.set(`z${i}`, { id: `z${i}`, workspace_id: ws, company_name: `업체${i}`, status: 'active', next_action: '', next_action_due_date: null, payload: { contactPhone: '010', fees: [{ kind: 'success', label: '성공보수', amount: 5_000_000 }], notes_list: [{ text: '옛 메모' }], fundingApplications: [{ programName: '벤처' }], services: {} }, created_at: at, updated_at: at })
  const other = (id: string, patch: Obj) => {
    const row = ct.get(id) as Obj
    return getSupabaseClient().from('operations_clients').update({ payload: { ...(row.payload as Obj), ...patch } }).eq('id', id)
  }
  const pick = async (id: string) => normalizeClientOps((await listClients(ws)).find((r) => r.id === id)!)
  await listClients(ws)
  const a = await pick('z3')
  check('Q1 번호 없이 저장된 옛 줄은 몇 번을 읽어도 같은 번호 · 만든 때도 그대로', JSON.stringify([a.fees, a.notes_list, a.fundingApplications]) === JSON.stringify(((b) => [b.fees, b.notes_list, b.fundingApplications])(await pick('z3'))) && a.fees[0].id.startsWith('old-fee-0-'), a.fees)
  await other('z3', { industry: '제조업' })
  const s3 = await saveClient({ ...a, contactPhone: '010-1111' })
  check('Q2 다른 기기가 다른 칸을 고친 뒤 전화번호만 저장 — 받을 돈 · 메모 · 신청 건이 두 줄이 되지 않는다 · 두 고침이 다 산다', s3.fees.length === 1 && s3.notes_list.length === 1 && s3.fundingApplications.length === 1 && s3.contactPhone === '010-1111' && s3.industry === '제조업', [s3.fees.length, s3.notes_list.length, s3.industry])
  // 먼저 읽은 창(옛 줄 그대로)과 나중에 읽은 사본이 달라도
  const first = await pick('z4')
  await listClients(ws)
  await other('z4', { industry: '도소매업' })
  const s4 = await saveClient({ ...first, contactPhone: '010-4444' })
  check('Q3 먼저 읽어 둔 화면에서 저장해도 같다', s4.fees.length === 1 && s4.notes_list.length === 1 && s4.industry === '도소매업')
  // 업무 항목이 늦게 불러와졌거나 그 사이 새로 생겼다
  const blank = { status: 'not_started', dueDate: '', nextStep: '', note: '', startedAt: null, completedAt: null, waitingSince: null }
  const old = await pick('z5')
  await listClients(ws)
  const withNew = { ...old, services: { ...old.services, custom_q1: blank } } as ClientOpsRecord
  await other('z5', { services: { custom_q1: { ...blank, status: 'in_progress', startedAt: at } } })
  const got = await saveClient({ ...withNew, contactPhone: '010-5555' }).catch((e: unknown) => e as Error)
  check("Q4 화면에만 있던 '시작 전' 칸 때문에 막히지 않는다 — 다른 기기의 '진행 중' 이 산다", !(got instanceof Error) && (got as ClientOpsRecord).services['custom_q1' as never]?.['status' as never] === 'in_progress' && (got as ClientOpsRecord).contactPhone === '010-5555', got instanceof Error ? got.message : 0)
  const base = { ...old, services: {} } as unknown as ClientOpsRecord
  const both = mergeClientEdits(base, { ...old, services: { custom_q1: { ...blank, status: 'done' } } } as never, { ...old, services: { custom_q1: { ...blank, status: 'on_hold' } } } as never)
  check('Q5 정말로 둘 다 바꾼 업무는 그대로 묻는다', both.conflicts.some((c) => c.path.startsWith('services.custom_q1')))
  clearShelves()
}

console.log(`\n${passed} passed, ${failed} failed`)
if (failed) process.exit(1)
