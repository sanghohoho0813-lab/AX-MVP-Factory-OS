/** D-1017 옮겨 오기 저장 — 답을 못 받은 저장 · 다른 탭 · 그 뒤 적은 업무 일기까지 되돌리기가 지키는가 */
const store = new Map<string, string>()
/** 다음 업체 저장이 '들어갔는데 답을 못 받은' 것이 되게 */
let loseAfter = -1
;(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => {
    store.set(k, String(v))
    if (/client/i.test(k) && loseAfter >= 0 && loseAfter-- === 0) throw new Error('연결이 끊겼어요')
  },
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: (i: number) => [...store.keys()][i] ?? null,
  get length() {
    return store.size
  },
} as Storage
;(globalThis as unknown as { window: unknown }).window = { localStorage: globalThis.localStorage, location: { search: '', href: 'http://localhost/', pathname: '/' }, addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => true }

const { importClients, undoImport, ImportStopped, ImportNotReady } = await import('../clientBulkImport')
const { guessColumns, readTable, rowsFromTable } = await import('../clientBulkPaste')
const { createClient, listClients } = await import('../clientOpsService')
const { createJournalEntry } = await import('../journalService')

let passed = 0
let failed = 0
const check = (name: string, ok: boolean, got?: unknown) => {
  if (ok) passed++
  else {
    failed++
    console.log(`✗ ${name}${got === undefined ? '' : ` — ${JSON.stringify(got).slice(0, 500)}`}`)
  }
}
const rows = (text: string) => {
  const { cells } = readTable(text)
  return rowsFromTable(cells, guessColumns(cells), '2026-12-29').rows
}
const names = async () => (await listClients(null)).map((c) => c.companyName).sort().join()
const LIST = rows('회사명\t대표\t연락처\n가나상사\t김가나\t010-1111-2221\n다라상사\t이다라\t010-1111-2222\n마바상사\t박마바\t010-1111-2223')
const input = { rows: LIST, kind: 'contract' as const, fillExisting: true, works: [] }
const stopped = async (run: Promise<unknown>) => {
  try {
    await run
  } catch (e) {
    if (e instanceof ImportStopped) return e
  }
  throw new Error('멈췄어야 한다')
}

{
  // 새 업체 — 들어갔는데 답을 못 받았다: 넣은 것으로 세고, 되돌리면 그것까지
  store.clear()
  loseAfter = 1
  const e = await stopped(importClients(null, input))
  check('S1 답을 못 받은 새 업체도 넣은 것으로 센다', e.done.added.length === 2 && e.pending === null && (await names()) === '가나상사,다라상사', [e.done.added.length, await names()])
  const rest = await importClients(null, input)
  check('S1 다시 누르면 남은 곳만', rest.added.length === 1 && (await names()) === '가나상사,다라상사,마바상사', await names())
  const u = await undoImport(null, { added: [...e.done.added, ...rest.added], filled: [], works: [] })
  check('S1 되돌리면 셋 다', u.removed === 3 && (await names()) === '', [u, await names()])
}
{
  // 빈 칸 채우기 — 답을 못 받은 것도 되돌린다
  store.clear()
  await createClient(null, { companyName: '가나상사', contactName: '김가나' })
  loseAfter = 0
  const e = await stopped(importClients(null, { ...input, rows: LIST.slice(0, 1) }))
  const now = (await listClients(null))[0]
  check('S2 답을 못 받은 빈 칸 채우기도 센다', e.done.filled.length === 1 && now.contactPhone === '010-1111-2221', [e.done.filled.length, now.contactPhone])
  const u = await undoImport(null, e.done)
  check('S2 되돌리면 채운 칸만 비운다', u.restored === 1 && (await listClients(null))[0].contactPhone === '' && (await listClients(null))[0].contactName === '김가나')
}
{
  // 다른 탭이 넣은 같은 이름의 업체는 내 것이 아니다
  store.clear()
  const mine = await importClients(null, { ...input, rows: LIST.slice(0, 1) })
  const other = await createClient(null, { companyName: '다라상사' })
  const again = await importClients(null, { ...input, rows: LIST.slice(0, 2), resume: { id: 'none', before: null, at: '2026-12-29T00:00:00.000Z' } })
  check('S3 다른 탭이 넣은 업체를 넣은 것으로 세지 않는다', again.added.length === 0, again.added.map((r) => r.companyName))
  await undoImport(null, { added: [...mine.added, ...again.added], filled: [], works: [] })
  check('S3 되돌려도 다른 탭의 업체는 남는다', (await listClients(null)).map((c) => c.id).join() === other.id, await names())
}
{
  // 옮긴 뒤 업무 일기를 적은 업체는 지우지 않는다
  store.clear()
  const r = await importClients(null, input)
  await createJournalEntry(null, null, { entryType: 'call', content: '첫 통화', clientId: r.added[1].id, entryDate: '2026-12-29' })
  const u = await undoImport(null, r)
  check('S4 통화 기록을 적은 업체는 남긴다', u.removed === 2 && u.kept === 1 && (await names()) === '다라상사', [u, await names()])
}
{
  // 두 탭에서 같이 누르면 하나만 돈다
  store.clear()
  const real = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  let held = false
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      locks: {
        request: async (_n: string, _o: unknown, run: (lock: unknown) => unknown) => {
          if (held) return run(null)
          held = true
          try {
            return await run({})
          } finally {
            held = false
          }
        },
      },
    },
  })
  const both = await Promise.allSettled([importClients(null, input), importClients(null, input)])
  check('S5 두 탭에서 같이 눌러도 한 벌', (await names()) === '가나상사,다라상사,마바상사' && both.filter((b) => b.status === 'rejected' && b.reason instanceof ImportNotReady).length === 1, [await names(), both.map((b) => b.status)])
  if (real) Object.defineProperty(globalThis, 'navigator', real)
}

console.log(`옮겨 오기 저장: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exitCode = 1
