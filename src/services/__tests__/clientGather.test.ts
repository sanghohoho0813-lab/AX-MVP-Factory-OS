/** D-1018 같은 분의 기록 둘을 하나로 — 찾기 · 어느 쪽을 남길지 · 무엇이 어디로 · 끊겨도 한 벌 · 되돌리기 */
const store = new Map<string, string>()
;(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: (i: number) => [...store.keys()][i] ?? null,
  get length() {
    return store.size
  },
} as Storage
;(globalThis as unknown as { window: unknown }).window = { localStorage: globalThis.localStorage, location: { search: '', href: 'http://localhost/', pathname: '/' }, addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => true }

const { gatherBlocks, gatherClients, gatherNoteId, gatherPick, gatherSummary, gatherTodo, gatheredRecord, undoGather, GatherChanged } = await import('../clientGather')
const { twinKey, twinOf, twinsOf } = await import('../clientTwin')
const { createClient, editClient, listClients, normalizeClientOps } = await import('../clientOpsService')
const { createJournalEntry, listJournal } = await import('../journalService')
const { HELLO_NEXT_ACTION } = await import('../leftWords')
import type { ClientOpsRecord } from '../../types/clientOps'
import { emptySales } from '../../types/clientOps'

let passed = 0
let failed = 0
const check = (name: string, ok: boolean, got?: unknown) => {
  if (ok) passed++
  else {
    failed++
    console.log(`FAIL  ${name}${got === undefined ? '' : ` — ${JSON.stringify(got).slice(0, 700)}`}`)
  }
}
const TODAY = '2026-12-29'
const NOW = '2026-12-29T03:00:00.000Z'
let n = 0
const rec = (p: Partial<ClientOpsRecord>): ClientOpsRecord => normalizeClientOps({ id: `c${++n}`, workspaceId: null, companyName: '', createdAt: '2026-12-01T00:00:00Z', updatedAt: NOW, ...p })
const lead = (p: Partial<ClientOpsRecord> = {}): ClientOpsRecord =>
  rec({
    companyName: '강하람',
    contactName: '강하람',
    contactPhone: '010-1234-5678',
    contactEmail: 'haram@test.kr',
    status: 'waiting',
    nextAction: HELLO_NEXT_ACTION,
    nextActionDueDate: TODAY,
    sales: { ...emptySales('lead', NOW), source: '스레드', concern: '직원 더 뽑으려는데 지원금이 궁금해요' },
    activity: [{ id: 'a1', kind: 'sales', text: '상담 신청 링크로 직접 신청 — 잠재고객 등록 · 스레드', serviceKey: null, at: NOW }],
    createdAt: NOW,
    ...p,
  })
const client = (p: Partial<ClientOpsRecord> = {}): ClientOpsRecord =>
  rec({ companyName: '하람정밀(주)', representativeName: '강하람', contactPhone: '010 1234 5678', businessNumber: '123-45-67890', status: 'active', nextAction: '진행 상황 보고', nextActionDueDate: '2027-01-05', ...p })

// ① 찾기
{
  const [l, c] = [lead(), client()]
  check('T1 신청 링크로 또 들어온 고객 — 연락처로 찾는다(서로)', twinOf(l, [l, c])?.id === c.id && twinOf(c, [l, c])?.id === l.id)
  check('T2 보관한 곳 · 자기 자신 · 번호 없음은 아님', twinOf(l, [l, { ...c, archivedAt: NOW }]) === null && twinOf(lead({ contactPhone: '' }), [c]) === null)
  const two = client({ id: 'two', companyName: '하람유통', businessNumber: '222-22-22222' })
  check('T3 한 대표의 두 회사(이름 · 번호 다름)는 같은 업체라고 하지 않는다', twinOf(two, [two, c]) === null)
  check('T3b 번호를 모르는 두 회사 이름도 마찬가지', twinOf(client({ id: 't3', companyName: '하람유통', businessNumber: '' }), [c]) === null)
  check('T4 사업자등록번호가 같으면 이름이 달라도 같은 업체', twinOf(client({ id: 'x', companyName: '하람', contactPhone: '' }), [c])?.id === c.id)
  check('T5 이름만 같고 사업자등록번호가 다르면 다른 회사', twinOf(client({ id: 'y', businessNumber: '999-99-99999' }), [c]) === null)
  check('T6 이름이 같으면(주식회사 · 띄어쓰기) 같은 업체로 본다', twinOf(rec({ companyName: '주식회사 하람 정밀' }), [c])?.id === c.id)
  check('T7 [다른 업체예요] 라고 한 둘은 다시 묻지 않는다(어느 쪽에 적었든)', twinOf({ ...l, decided: { [twinKey(c.id)]: { a: 'no', at: NOW } } }, [c]) === null && twinOf(c, [{ ...l, decided: { [twinKey(c.id)]: { a: 'no', at: NOW } } }]) === null)
  check('T8 +82 로 적은 번호도', twinOf(lead({ contactPhone: '+82 10-1234-5678' }), [c])?.id === c.id)
}
// ② 어느 쪽을 남길까 · 막힘
{
  const [l, c] = [lead(), client()]
  check('P1 계약 고객을 남기고 신청 기록을 옮긴다(순서와 상관없이)', gatherPick(l, c, TODAY).keep.id === c.id && gatherPick(c, l, TODAY).keep.id === c.id && gatherPick(c, l, TODAY).blocks.length === 0)
  const old = rec({ companyName: '하람정밀', contactPhone: '010-1234-5678', status: 'waiting' })
  check('P2 둘 다 잠재고객이면 신청 링크로 들어온 쪽을 옮긴다', gatherPick(l, old, TODAY).from.id === l.id && gatherPick(old, l, TODAY).from.id === l.id)
  const docs = lead()
  docs.documents.businessRegistration = { ...docs.documents.businessRegistration, received: true }
  check('P3 서류가 붙은 신청 기록은 옮기지 않는다 — 대신 가벼운 쪽을 옮긴다', gatherBlocks(docs, TODAY)[0] === '받은 서류 1개가 있어요' && gatherPick(docs, old, TODAY).from.id === old.id)
  check('P4 둘 다 못 옮기면 까닭', gatherPick(docs, c, TODAY).blocks.length > 0)
  check('P5 열려 있는 올리기 링크 · 받을 돈이 있으면 막힘', gatherBlocks(lead({ uploadHint: { slug: 'abcdefghjkmnpqrstuvw', until: '2027-01-10' } }), TODAY).length === 1 && gatherBlocks(lead({ uploadHint: { slug: 'abcdefghjkmnpqrstuvw', until: '2026-12-01' } }), TODAY).length === 0)
}
// ③ 무엇이 어디로
{
  const [l, c] = [lead(), client()]
  const r = gatheredRecord(c, l, NOW)
  check('G1 빈 칸만 채운다 — 이메일은 채우고 · 이름 · 연락처 · 상태 · 다음 약속은 그대로', r.contactEmail === 'haram@test.kr' && r.contactName === '강하람' && r.companyName === '하람정밀(주)' && r.contactPhone === '010 1234 5678' && r.status === 'active' && r.nextAction === '진행 상황 보고')
  const note = r.notes_list.find((x) => x.id === gatherNoteId(l.id))?.text ?? ''
  check('G2 남긴 말 · 적힌 이름은 메모 한 장으로', note.includes('상담 신청에 남긴 말 — 직원 더 뽑으려는데 지원금이 궁금해요') && note.includes('적힌 이름: 강하람'), note)
  check('G3 활동 기록이 합쳐지고 모았다고 남는다', r.activity.some((a) => a.id === 'a1') && r.activity[0].text === "'강하람' 기록을 이 업체로 모음")
  check('G4 두 번 해도 한 벌', JSON.stringify(gatheredRecord(r, l, NOW).notes_list) === JSON.stringify(r.notes_list) && gatheredRecord(r, l, NOW).activity.length === r.activity.length)
  check('G5 이미 다음 약속이 있으면 연락드리기는 할 일로', gatherTodo(c, l)?.content === '상담 신청하셨어요 — 연락드리기' && gatherTodo(c, l)?.due === TODAY && gatherTodo(client({ nextAction: '', nextActionDueDate: '' }), l) === null)
  const free = gatheredRecord(client({ nextAction: '', nextActionDueDate: '' }), l, NOW)
  check('G6 다음 약속이 비어 있으면 그대로 받는다', free.nextAction === HELLO_NEXT_ACTION && free.nextActionDueDate === TODAY)
  check('G7 서로 다른 값은 메모에(덮지 않는다)', (() => { const x = gatheredRecord(client({ contactEmail: 'old@test.kr' }), l, NOW); return x.contactEmail === 'old@test.kr' && x.notes_list[0].text.includes('이메일: haram@test.kr') })())
  const pros = rec({ companyName: '하람정밀', contactPhone: '010-1234-5678', status: 'waiting', sales: { ...emptySales('m1done', NOW), interests: ['절세'] } })
  const p = gatheredRecord(pros, lead({ sales: { ...emptySales('lead', NOW), source: '인스타', concern: '가지급금', interests: ['정책자금'] } }), NOW)
  check('G8 잠재고객이면 영업 칸도 — 단계는 그대로 · 유입 · 고민 · 관심 보탬', p.sales?.stage === 'm1done' && p.sales.source === '인스타' && p.sales.concern === '가지급금' && p.sales.interests.join() === '절세,정책자금', p.sales)
  check('G9 계약 고객에게는 빈 영업 칸을 만들지 않는다', r.sales === null)
  const met = gatheredRecord(c, lead({ sales: { ...emptySales('m1done', NOW), meetings: [{ id: 'm1', at: NOW, round: 1, text: '첫 미팅', reaction: '', issues: [], hesitant: [], nextDocs: [] }] } }), NOW)
  check('G10 미팅 기록은 계약 고객에게도 따라간다(단계는 계약 완료)', met.sales?.meetings?.length === 1 && met.sales.stage === 'contracted', met.sales)
  check('G11 확인 창에 옮기는 것', gatherSummary(c, l, 2).join('|') === "남긴 말 — '직원 더 뽑으려는데 지원금이 궁금해요'|빈 칸 채우기 — 담당자 · 이메일|업무 일기 · 할 일 2줄|할 일 — 상담 신청하셨어요 — 연락드리기", gatherSummary(c, l, 2))
}
// ④ 저장 · 되돌리기(연습 모드 저장소)
{
  const mk = async (r: ClientOpsRecord) => {
    const made = await createClient(null, { companyName: r.companyName, status: r.status })
    return editClient(null, made.id, (f) => ({ ...r, id: f.id, createdAt: f.createdAt, updatedAt: f.updatedAt }))
  }
  const c = await mk(client())
  const l = await mk(lead())
  const j = await createJournalEntry(null, null, { entryType: 'call', content: '첫 통화', clientId: l.id })
  const done = await gatherClients({ workspaceId: null, userId: null, keepId: c.id, from: l })
  const after = new Map((await listClients(null)).map((r) => [r.id, r]))
  const js = await listJournal(null)
  check('S1 남긴 쪽에 옮기고 · 옮긴 쪽은 보관(지우지 않음)', after.get(c.id)?.contactEmail === 'haram@test.kr' && !!after.get(l.id)?.archivedAt && after.get(l.id)?.sales?.concern.startsWith('직원') === true)
  check('S2 업무 일기는 따라가고 · 연락드리기 할 일 한 줄', js.find((e) => e.id === j.id)?.clientId === c.id && js.filter((e) => e.clientId === c.id && e.content === '상담 신청하셨어요 — 연락드리기' && e.dueDate === l.nextActionDueDate).length === 1, js.map((e) => [e.content, e.clientId, e.dueDate]))
  let again = ''
  await gatherClients({ workspaceId: null, userId: null, keepId: c.id, from: l }).catch((e: unknown) => (again = e instanceof GatherChanged ? e.message : 'other'))
  check('S3 이미 모은 것을 또 누르면 멈춘다', again === '이미 보관한 업체예요', again)
  // 그 뒤 고친 칸은 되돌려도 남는다
  await editClient(null, c.id, (r) => ({ ...r, industry: '제조' }))
  await undoGather(null, done)
  const back = new Map((await listClients(null)).map((r) => [r.id, r]))
  const jb = await listJournal(null)
  check('S4 되돌리면 둘 다 처음대로 — 그 뒤 고친 칸(업종)은 남는다', back.get(c.id)?.contactEmail === '' && back.get(c.id)?.notes_list.length === 0 && back.get(c.id)?.industry === '제조' && back.get(l.id)?.archivedAt === null && jb.find((e) => e.id === j.id)?.clientId === l.id && !jb.some((e) => e.content.startsWith('상담 신청하셨어요')), { e: back.get(c.id)?.contactEmail, n: back.get(c.id)?.notes_list })
  // 두 번 빠르게 눌러도 한 번
  const [x, y] = await Promise.all([gatherClients({ workspaceId: null, userId: null, keepId: c.id, from: l }), gatherClients({ workspaceId: null, userId: null, keepId: c.id, from: l })])
  const twice = (await listClients(null)).find((r) => r.id === c.id)
  check('S5 두 번 눌러도 한 번 — 메모 한 장 · 할 일 한 줄', x === y && twice?.notes_list.length === 1 && (await listJournal(null)).filter((e) => e.content.startsWith('상담 신청하셨어요')).length === 1)
  // 그 사이 서류가 붙으면 멈춘다
  const l2 = await mk(lead({ contactEmail: '' }))
  await editClient(null, l2.id, (r) => ({ ...r, documents: { ...r.documents, businessRegistration: { ...r.documents.businessRegistration, received: true } } }))
  let stop = ''
  await gatherClients({ workspaceId: null, userId: null, keepId: c.id, from: l2 }).catch((e: unknown) => (stop = e instanceof Error ? e.message : ''))
  check('S6 창을 연 사이 서류가 붙었으면 옮기지 않고 까닭', stop.includes('받은 서류 1개가 있어요') && (await listClients(null)).find((r) => r.id === l2.id)?.archivedAt === null, stop)
}

// ⑤ 보관하는 마지막 저장이 끊긴다 → 이어서 → 되돌리기
{
  const mk = async (r: ClientOpsRecord) => {
    const made = await createClient(null, { companyName: r.companyName, status: r.status })
    return editClient(null, made.id, (f) => ({ ...r, id: f.id, createdAt: f.createdAt, updatedAt: f.updatedAt }))
  }
  const c = await mk(client())
  const l = await mk(lead())
  const j = await createJournalEntry(null, null, { entryType: 'call', content: '이어 할 통화', clientId: l.id })
  const ls = globalThis.localStorage
  const real = ls.setItem
  ls.setItem = (k: string, v: string) => {
    if (k.includes('operations_clients') && (JSON.parse(v) as ClientOpsRecord[]).find((r) => r.id === l.id)?.archivedAt) throw new Error('끊김')
    real(k, v)
  }
  let cut = ''
  await gatherClients({ workspaceId: null, userId: null, keepId: c.id, from: l }).catch((e: unknown) => (cut = String(e)))
  ls.setItem = real
  const mid = new Map((await listClients(null)).map((r) => [r.id, r]))
  check('S7 끊기면 오류 · 옮길 쪽은 목록에 그대로', cut !== '' && mid.get(l.id)?.archivedAt === null && mid.get(c.id)?.contactEmail === 'haram@test.kr', cut)
  // 그 사이 사람이 업종을 적는다
  await editClient(null, c.id, (r) => ({ ...r, industry: '도매' }))
  const done = await gatherClients({ workspaceId: null, userId: null, keepId: c.id, from: l })
  const full = (await listClients(null)).find((r) => r.id === c.id)
  check('S8 다시 누르면 이어서 — 메모 한 장 · 할 일 한 줄 · 활동 한 줄', full?.notes_list.length === 1 && (await listJournal(null)).filter((e) => e.clientId === c.id && e.content.startsWith('상담 신청하셨어요')).length === 1 && full.activity.filter((a) => a.text.includes('이 업체로 모음')).length === 1)
  await undoGather(null, done)
  const back = new Map((await listClients(null)).map((r) => [r.id, r]))
  const jb = await listJournal(null)
  check('S9 이어 한 것도 되돌리면 처음까지 — 채운 칸 · 메모 · 할 일 0 · 그 사이 적은 업종은 남는다', !done.resumed && back.get(c.id)?.contactEmail === '' && back.get(c.id)?.notes_list.length === 0 && back.get(c.id)?.industry === '도매' && back.get(l.id)?.archivedAt === null && jb.find((e) => e.id === j.id)?.clientId === l.id && !jb.some((e) => e.clientId === c.id && e.content.startsWith('상담 신청하셨어요')), { c: back.get(c.id)?.contactEmail, n: back.get(c.id)?.notes_list, i: back.get(c.id)?.industry })
}
// ⑥ 한 대표의 회사 둘 — 연락처만 같으면 둘 다 보여 주고 고르게
{
  const c1 = client()
  const c2 = client({ companyName: '다른상사', businessNumber: '321-81-22222' })
  const l = lead()
  const c3 = lead({ companyName: `${c1.companyName}` })
  check('T1 연락처가 같은 업체 둘 다', twinsOf(l, [l, c1, c2]).map((c) => c.id).join() === [c1.id, c2.id].join(), twinsOf(l, [l, c1, c2]).map((c) => c.companyName))
  check('T2 회사 이름까지 적었으면 그 업체 하나만', twinsOf(c3, [c3, c1, c2]).map((c) => c.id).join() === c1.id, twinsOf(c3, [c3, c1, c2]).map((c) => c.companyName))
}

console.log(`clientGather: ${passed} passed, ${failed} failed`)
if (failed) process.exit(1)
