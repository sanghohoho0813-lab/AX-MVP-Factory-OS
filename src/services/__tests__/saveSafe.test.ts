/**
 * D-1022 저장한 것이 말없이 사라지지 않는다 — 규칙 시험.
 *  A 늦게 온 저장을 새 판 위에(rebaseOnOwn) · B 되돌리기는 그 고침만(undoEdits) · C 오래 걸린 결과를 지금 기록 위에(ontoNow)
 *  D 모듈 기록 한 줄 합치기(mergeRow) · E 답을 못 받고 다시 눌러도 한 벌(insertOnce) · F 상품표 읽기 · 저장 · G 내 정보 덮지 않기
 */
import { mergeRow, ontoNow, rebaseOnOwn, recordGap, undoEdits } from '../clientMerge'
import { normalizeClientOps } from '../clientOpsService'
import { __forgetUnsure, answerLost, insertOnce, sameSig } from '../insertOnce'
import { pickCatalog } from '../catalogPrices'
import type { ClientNote, ClientOpsRecord } from '../../types/clientOps'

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
const note = (id: string, text: string): ClientNote => ({ id, text, pinned: false, createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z' })
const base: ClientOpsRecord = normalizeClientOps({ id: 'c1', workspaceId: 'w1', companyName: '한빛정밀', contactName: '이과장', contactPhone: '010-1111-2222', industry: '제조', notes_list: [note('n1', '첫 상담')], createdAt: '2026-12-01T00:00:00Z', updatedAt: 'v1' })
const edit = (r: ClientOpsRecord, part: Partial<ClientOpsRecord>, v = r.updatedAt): ClientOpsRecord => ({ ...structuredClone(r), ...part, updatedAt: v })

/* A — 이 창의 늦은 저장 */
{
  const v2 = edit(base, { notes_list: [note('n2', '방금 적은 메모'), ...(base.notes_list ?? [])] }, 'v2')
  const late = edit(base, { industry: '금속 가공' })
  const out = rebaseOnOwn(late, [base, v2])
  check('A1 읽은 판에서 고친 늦은 저장 → 그 사이 적은 메모가 남고 고친 칸도 들어간다', out.industry === '금속 가공' && (out.notes_list ?? []).some((n) => n.text === '방금 적은 메모'), out.notes_list)
  const typing = edit(v2, { contactName: '이과장님' })
  check('A2 새 판을 보고 고친 것은 그대로', recordGap(rebaseOnOwn(typing, [base, v2]), typing) === 0)
  check('A3 판이 하나면(처음 저장) 그대로', rebaseOnOwn(late, [base]) === late)
  const same = edit(v2, { contactPhone: '010-0000-0000' }, 'v3')
  const wins = rebaseOnOwn(edit(base, { contactPhone: '010-7777-7777' }), [base, v2, same])
  check('A4 같은 칸이면 나중에 누른 저장이 이긴다 · 다른 칸은 남는다', wins.contactPhone === '010-7777-7777' && (wins.notes_list ?? []).length === 2, { p: wins.contactPhone, n: wins.notes_list?.length })
  const back = edit(base, {}, 'v1')
  check('A5 읽은 판 그대로의 저장은 되돌리기 — 합치지 않는다', recordGap(rebaseOnOwn(back, [base, v2]), back) === 0)
  const on = edit(v2, { notes: '켬' }, 'v3')
  const off = edit(on, { notes: v2.notes }, 'v1')
  check('A6 켰다가 끈 것은 끈 것 그대로(그 전 판과 같아졌어도)', recordGap(rebaseOnOwn(off, [base, v2, on]), off) === 0)
}

/* B — 되돌리기 */
{
  const after = edit(base, { industry: '도매', contactName: '박부장' }, 'v2')
  const now = edit(after, { notes_list: [note('n9', '그 뒤 메모'), ...(after.notes_list ?? [])] }, 'v3')
  const out = undoEdits(base, after, now)
  check('B1 그 고침만 되돌리고 그 뒤 적은 메모는 남는다', out.industry === '제조' && out.contactName === '이과장' && (out.notes_list ?? []).some((n) => n.id === 'n9'), out)
  const now2 = edit(after, { industry: '수출' }, 'v3')
  check('B2 그 뒤 또 고친 칸은 그 값 그대로(되돌리지 않는다)', undoEdits(base, after, now2).industry === '수출')
  const asked = edit(base, { docRequests: [{ id: 'r1', askedAt: '2026-12-10', names: ['사업자등록증'] }] as unknown as ClientOpsRecord['docRequests'] }, 'v2')
  const now3 = edit(asked, { docRequests: [...(asked.docRequests ?? []), { id: 'r2', askedAt: '2026-12-11', names: ['재무제표'] }] as unknown as ClientOpsRecord['docRequests'] }, 'v3')
  const gone = undoEdits(base, asked, now3)
  check('B3 처음 생긴 요청을 되돌려도 그 뒤 한 요청은 남는다', (gone.docRequests ?? []).length === 1 && (gone.docRequests ?? [])[0]?.id === 'r2', gone.docRequests)
}

/* C — 오래 걸린 일 */
{
  const made = edit(base, { industry: '금속 가공', contactName: '서류에서 읽은 이름' })
  const now = edit(base, { contactName: '사람이 고친 이름' }, 'v2')
  const out = ontoNow(base, made, now)
  check('C1 읽는 사이 사람이 고친 칸이 먼저 · 나머지는 들어간다', out.contactName === '사람이 고친 이름' && out.industry === '금속 가공', out)
  check('C2 그 사이 바뀐 것이 없으면 만든 것 그대로', ontoNow(base, made, base) === made)
}

/* D — 모듈 기록 한 줄 */
{
  const before = { status: 'preparing', memo: '', rounds: [{ id: 'r1', amount: 100, paid: false }, { id: 'r2', amount: 100, paid: false }] }
  const mine = { ...before, memo: '서류 받음' }
  const theirs = { memo: '', status: 'preparing', rounds: [{ paid: true, id: 'r1', amount: 100 }, { amount: 100, id: 'r2', paid: false }] }
  const a = mergeRow(before, mine, theirs)
  check('D1 휴대폰의 수령 확인 + PC 의 메모 → 둘 다 · 겹침 없음(칸 순서가 달라도)', !a.clash && a.data.memo === '서류 받음' && (a.data.rounds as { paid: boolean }[])[0].paid, a)
  const b = mergeRow(before, { ...before, rounds: [before.rounds[0], { id: 'r2', amount: 100, paid: true }] }, theirs)
  check('D2 회차마다 — 서로 다른 회차의 수령 확인이 둘 다 남는다', !b.clash && (b.data.rounds as { paid: boolean }[]).every((r) => r.paid), b)
  const c = mergeRow(before, { ...before, memo: 'PC' }, { ...theirs, memo: '휴대폰' })
  check('D3 같은 칸을 다르게 고쳤으면 내 것 + 겹쳤다고 알린다', c.clash && c.data.memo === 'PC' && (c.data.rounds as { paid: boolean }[])[0].paid, c)
  const d = mergeRow({ a: 1, b: 2 }, { a: 1 }, { a: 5, b: 2 })
  check('D4 내가 비운 칸은 비고, 그쪽이 고친 칸은 남는다', d.data.a === 5 && !('b' in d.data) && !d.clash, d)
}

/* E — 답을 못 받고 다시 */
await (async () => {
  const lost = () => new TypeError('Failed to fetch')
  const refused = () => Object.assign(new Error('new row violates row-level security policy'), { code: '42501' })
  check('E1 끊김과 거절을 가른다', answerLost(lost()) && !answerLost(refused()) && answerLost(new Error('Load failed')) && answerLost(new Error('NetworkError when attempting to fetch resource.')) && !answerLost(new Error('금액과 날짜를 확인해 주세요.')))
  const db = new Map<string, string>()
  let mode: 'ok' | 'lost-after' | 'lost-before' | 'refuse' = 'ok'
  let up = true
  let n = 0
  const put = (text: string, sig = sameSig('x', 'w1', { text })) =>
    insertOnce({
      sig,
      id: `id${++n}`,
      insert: async (id) => {
        if (mode === 'refuse') throw refused()
        if (mode === 'lost-before') throw lost()
        if (db.has(id)) throw Object.assign(new Error('duplicate key'), { code: '23505' })
        db.set(id, text)
        if (mode === 'lost-after') throw lost()
        return id
      },
      find: async (id) => {
        if (!up) throw lost()
        return db.has(id) ? id : null
      },
    })
  const tryPut = (t: string) => put(t).catch((e: Error) => `X ${e.message}`)
  __forgetUnsure()
  mode = 'lost-after'
  check('E2 저장은 됐는데 답만 못 받음 → 찾아보고 저장된 것으로(한 줄)', (await tryPut('택시비')) === 'id1' && db.size === 1, [...db])
  up = false
  check('E3 찾아보지도 못하면 못 했다고 한다', (await tryPut('커피')).startsWith('X') && db.size === 2)
  mode = 'ok'
  up = true
  check('E4 다시 누르면 새로 만들지 않고 그 줄', (await tryPut('커피')) === 'id2' && db.size === 2, [...db])
  check('E5 그 뒤 같은 내용을 또 적으면 새 줄(정말 두 번 쓴 돈)', (await tryPut('커피')) === 'id4' && db.size === 3, [...db])
  mode = 'lost-before'
  up = false
  await tryPut('점심')
  mode = 'ok'
  up = true
  check('E6 저장이 닿지도 않았으면 다시 누를 때 만든다', (await tryPut('점심')) === 'id5' && db.size === 4, [...db])
  mode = 'refuse'
  await tryPut('막힌 것')
  mode = 'ok'
  check('E7 분명히 거절된 것은 기억하지 않는다', (await tryPut('막힌 것')) === 'id8' && db.size === 5, [...db])
  mode = 'lost-after'
  up = false
  await tryPut('갑')
  mode = 'ok'
  up = true
  check('E8 다른 내용은 다른 줄', (await tryPut('을')) === 'id10' && db.size === 7, [...db])
  check('E9 넣는 순간의 시각이 달라도 같은 내용', sameSig('c', 'w', { a: 1, at: '2026-12-29T01:02:03.456Z' }) === sameSig('c', 'w', { a: 1, at: '2026-12-29T01:03:03.456+09:00' }) && sameSig('c', 'w', { a: 1 }) !== sameSig('c', 'w2', { a: 1 }))
})()

/* F — 상품표 */
{
  const rows = [
    { id: 'b', data: { key: 'prices', value: { p1: 300 } } },
    { id: 'k', data: { key: 'kinds', value: { p1: 'fee' } } },
    { id: 'a', data: { key: 'prices', value: { p1: 100, p2: 200 } } },
  ]
  const p = pickCatalog(rows, 'prices')
  check('F1 줄이 둘로 갈라졌어도 전에 고친 가격이 보인다 · 같은 상품은 새것', p.id === 'b' && p.value.p1 === 300 && p.value.p2 === 200, p)
  const q = pickCatalog([{ id: 'b', data: { key: 'prices', whole: true, value: { p1: 300 } } }, rows[2]], 'prices')
  check('F2 한 번 합쳐 저장한 뒤에는 그 줄만(원본으로 되돌린 상품이 되살아나지 않게)', q.id === 'b' && !('p2' in q.value), q)
  check('F3 없으면 빈 값', JSON.stringify(pickCatalog([], 'kinds')) === '{"value":{}}')
}

console.log(`\n${passed} passed, ${failed} failed`)
if (failed) process.exit(1)
