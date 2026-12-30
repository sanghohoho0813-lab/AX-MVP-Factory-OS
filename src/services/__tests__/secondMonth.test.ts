/** D-1048 두 번째 달에 걸리던 것 — 약속 시각 · 앱에 보이는 숫자 · 되돌린 계약의 돈 · 이번 달 계약 · 업무 일기 통화 · 답을 못 받은 문의 */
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
;(globalThis as unknown as { window: unknown }).window = { localStorage: globalThis.localStorage, location: { search: '', href: 'http://localhost/', pathname: '/', origin: 'https://os.example.com' }, addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => true }

import type { ClientOpsRecord, FeeItem } from '../../types/clientOps'
const { normalizeClientOps } = await import('../clientOpsService')
const { meetClock, clockLabel } = await import('../notify/notifyPlan')
const { readCount } = await import('../marketing/readCount')
const { liveCash, leftWorkOf, withLeftDropped } = await import('../leftClient')
const { moneyPlanOf } = await import('../feeStatus')
const { signedInMonth, withSalesStage } = await import('../salesPipeline')
const { withContractClose, contractCloseDraft } = await import('../salesContract')
const { careItemFor } = await import('../clientCare')
const { journalTouch } = await import('../recontact')

let pass = 0
let fail = 0
const check = (name: string, ok: boolean, got?: unknown) => {
  if (ok) pass += 1
  else {
    fail += 1
    console.log(`FAIL  ${name}`, got === undefined ? '' : JSON.stringify(got))
  }
}
const rec = (o: Record<string, unknown> = {}): ClientOpsRecord => normalizeClientOps({ id: 'c1', companyName: '다움상사', representativeName: '김하늘', status: 'waiting', createdAt: '2026-10-01T00:00:00Z', updatedAt: '2026-10-01T00:00:00Z', ...o })
const fee = (o: Partial<FeeItem> = {}): FeeItem => ({ id: 'f1', label: '계약금', amount: 1_000_000, dueDate: null, receivedAt: null, note: '', ...o }) as FeeItem

/* ① 약속 글의 시각 — 시각 칸으로 고른 꼴이 아니어도 */
const CLOCKS: [string, string | null, string?][] = [
  ['2차 미팅 · 오후 2시', '오후 2시', '2차 미팅'],
  ['공장 방문 오후 2시 45분', '오후 2시 45분', '공장 방문'],
  ['오후 2시 45분 공장 방문', '오후 2시 45분', '공장 방문'],
  ['14:30 방문', '오후 2시 30분', '방문'],
  ['오후 6시', '오후 6시', ''],
  ['저녁 7시 식사 미팅', '오후 7시', '식사 미팅'],
  ['오후 3시~5시 교육', '오후 3시', '교육'],
  ['오후 2시에 방문', '오후 2시', '방문'],
  ['오전 10시부터 실사', '오전 10시', '실사'],
  ['3시 방문', '오후 3시', '방문'],
  ['본사 방문 3시', '오후 3시', '본사 방문'],
  // 만나는 시각이 아닌 말 · 시각이 아닌 숫자는 읽지 않는다
  ['오후 5시까지 서류 받기', null],
  ['오후 3시 전에 전화', null],
  ['2차 미팅', null],
  ['자료 3시간 분량 검토', null],
  ['2시간 교육', null],
  ['1주년 안부 전화', null],
  ['견적 1:1 상담', null],
  ['', null],
]
for (const [text, want, base] of CLOCKS) {
  const got = meetClock(text)
  check(`약속 시각 '${text}' → ${want ?? '없음'}`, (got ? clockLabel(got.clock) : null) === want && (base === undefined || got?.base === base), got && { clock: clockLabel(got.clock), base: got.base })
}

/* ② 기록표 숫자 — 앱에 보이는 그대로 */
const COUNTS: [string, number | null | undefined][] = [
  ['', null],
  ['  ', null],
  ['5300', 5300],
  ['5,300', 5300],
  ['1.2만', 12000],
  ['5.3천', 5300],
  ['1.2K', 1200],
  ['1.1M', 1_100_000],
  ['1만 2천', 12000],
  ['1만2,345', 12345],
  ['조회 320회', 320],
  ['좋아요 12개', 12],
  ['０', 0],
  ['많음', undefined],
  ['12-3', undefined],
  ['1.2.3', undefined],
]
for (const [text, want] of COUNTS) check(`숫자 '${text}' → ${String(want)}`, readCount(text) === want, readCount(text) ?? String(readCount(text)))

/* ③ 되돌린 계약의 돈 — 없어진 계약금액이 받을 돈 · 다음 계약에 남지 않는다 */
{
  const signed = withSalesStage(rec({ contract: { signedAt: '2026-11-03', cashAmount: 3_000_000 }, fees: [fee({ id: 'a', amount: 1_000_000, receivedAt: '2026-11-05' }), fee({ id: 'b', label: '잔금', amount: 2_000_000 })] }), 'contracted', '2026-11-03T01:00:00Z')
  check('계약 중에는 적힌 계약금액 그대로', liveCash(signed) === 3_000_000 && moneyPlanOf(signed, '2026-12-30').contract === 3_000_000)
  const undone = withSalesStage(signed, 'lost', '2026-12-10T01:00:00Z')
  const w = leftWorkOf(undone)
  check('이탈하면 남은 잔금을 묻는다', w?.total === 2_000_000, w)
  const dropped = withLeftDropped(undone, { id: w?.id ?? '', feeIds: (w?.fees ?? []).map((f) => f.id), reqIds: [] }, '2026-12-10')
  check('받지 않기로 하면 계약금액도 받은 돈만큼만 — 매출 · 비용에 다시 안 나타난다', dropped.contract.cashAmount === 1_000_000 && dropped.fees.length === 1 && moneyPlanOf(dropped, '2026-12-30').contract === 1_000_000, [dropped.contract.cashAmount, moneyPlanOf(dropped, '2026-12-30').contract])
  // 예전에 이미 뺀 기록(계약금액이 그대로 남은)도 같은 숫자로 읽힌다
  const old = { ...dropped, contract: { ...dropped.contract, cashAmount: 3_000_000 } }
  check('예전에 정리한 기록도 같은 숫자', moneyPlanOf(old, '2026-12-30').contract === 1_000_000, moneyPlanOf(old, '2026-12-30').contract)
  // 다시 계약 — 이번 계약만 더해진다
  const back = withSalesStage(dropped, 'terms', '2026-12-20T01:00:00Z')
  const d = contractCloseDraft(back, { today: '2026-12-28', pilot: true } as never)
  const again = withContractClose(back, { ...d, signedAt: '2026-12-28', kind: 'cash', lines: [{ label: '새 계약금', amount: 1_500_000 }] as never }, '2026-12-28T02:00:00Z')
  const undoneOnly = { ...old, status: 'waiting', sales: { ...old.sales!, stage: 'terms' } } as ClientOpsRecord
  const redo = withContractClose(undoneOnly, { ...contractCloseDraft(undoneOnly, { today: '2026-12-28', pilot: true } as never), signedAt: '2026-12-28', kind: 'cash', lines: [{ label: '새 계약금', amount: 1_500_000 }] as never }, '2026-12-28T02:00:00Z')
  check('되돌린 계약(예전 기록)을 다시 계약해도 없어진 계약금액을 더하지 않는다', redo.contract.cashAmount === 2_500_000, redo.contract.cashAmount)
  check('다시 계약하면 받은 돈 + 이번 계약', again.contract.cashAmount === 2_500_000 && moneyPlanOf(again, '2026-12-28').contract === 2_500_000, [again.contract.cashAmount, back.status, back.sales?.stage, back.sales?.history, again.fees.map((f) => [f.label, f.amount])])
}

/* ④ 이번 달 계약 — 계약일로 */
{
  const late = withSalesStage(rec({ contract: { signedAt: '2026-11-28', cashAmount: 100 } }), 'contracted', '2026-12-02T01:00:00Z')
  check('지난달 계약을 이번 달에 옮겨 적어도 지난달 계약', signedInMonth(late, '2026-11') && !signedInMonth(late, '2026-12'))
  const none = { ...withSalesStage(rec(), 'contracted', '2026-12-02T01:00:00Z') }
  const bare = { ...none, contract: { ...none.contract, signedAt: null } } as ClientOpsRecord
  check('계약일을 안 적었으면 계약 완료로 옮긴 달', signedInMonth(bare, '2026-12') && !signedInMonth(bare, '2026-11'), [bare.status, bare.sales?.stage, bare.sales?.movedAt])
  check('계약 전 업체는 세지 않는다', !signedInMonth(rec(), '2026-12'))
}

/* ⑤ 업무 일기에 적은 통화도 챙긴 것 */
{
  const c = rec({ status: 'active', contract: { signedAt: '2026-06-01', cashAmount: 100 }, createdAt: '2026-06-01T00:00:00Z' })
  const before = careItemFor(c, '2026-12-30')
  check('오래 조용한 계약 고객은 챙길 곳', before !== null, before)
  const touch = journalTouch([{ id: 'j1', clientId: 'c1', entryType: 'call', content: '통화 — 안부', entryDate: '2026-12-30', createdAt: '2026-12-30T01:00:00Z', dueDate: '', completed: false } as never], '2026-12-30')
  const after = careItemFor(c, '2026-12-30', touch.get('c1'))
  check('오늘 통화했으면 조용한 곳이 아니다', !(after && /조용|연락/.test(JSON.stringify(after))), after)
}

console.log(`second-month: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
