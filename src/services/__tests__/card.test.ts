/** D-1037 명함 → 새 고객 */
const store = new Map<string, string>()
/** 몇 번째 업체 저장에서 끊기나(0 = 안 끊김) */
let failAt = 0
let writes = 0
;(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => {
    if (/client/i.test(k)) {
      writes += 1
      if (failAt && writes === failAt) throw new Error('저장 공간이 가득 찼습니다')
    }
    store.set(k, String(v))
  },
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: (i: number) => [...store.keys()][i] ?? null,
  get length() {
    return store.size
  },
} as Storage
;(globalThis as unknown as { window: unknown }).window = { localStorage: globalThis.localStorage, location: { search: '', href: 'http://localhost/', pathname: '/' }, addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => true }

import type { CardRead } from '../bizCard'
import type { CardRow } from '../cardSave'
import type { ClientOpsRecord } from '../../types/clientOps'
import { PHOTOS, TEXTS, VCF } from './cardCases'
const { EMPTY_CARD, readCard, readVcf } = await import('../bizCard')
const { CardsStopped, clientOfCard, samePhoneClient, saveCards } = await import('../cardSave')
const { cardTodo, metLines, readCardTodo, sourceOfPlace } = await import('../cardMet')
const { listClients, normalizeClientOps, saveClient } = await import('../clientOpsService')
const { STORAGE_KEYS } = await import('../../storage/localStore')
const { joinImports, undoImport } = await import('../clientBulkImport')
const { outboundNotices, withNoticeSent } = await import('../outbound')
const { cardAsk } = await import('../command/registerCommand')
const { planCommand } = await import('../command/router')
const { cardSaid, docPutOf } = await import('../docPut')

let pass = 0
let fail = 0
const check = (name: string, ok: boolean, got?: unknown) => {
  if (ok) pass += 1
  else {
    fail += 1
    console.log('FAIL ', name, got === undefined ? '' : JSON.stringify(got).slice(0, 900))
  }
}
const off = (got: CardRead, want: Partial<CardRead>) => Object.entries(want).filter(([k, v]) => got[k as keyof CardRead] !== v).map(([k, v]) => `${k}: '${got[k as keyof CardRead]}' ≠ '${v}'`)

for (const p of PHOTOS) {
  const r = readCard(p.text, p.extra)
  const bad = off(r.card, p.want)
  check(`사진 ${p.id}`, bad.length === 0 && !r.many, [bad, r])
}
for (const p of TEXTS) {
  const r = readCard(p.text)
  const bad = off(r.card, p.want)
  check(`글 — ${p.why}`, bad.length === 0 && (p.unsure === undefined || r.unsure.join() === p.unsure), [bad, r])
}
{
  const v = readVcf(VCF)
  check('연락처 파일 — 여러 명 · 옛 휴대폰 꼴 · 이름 칸에 회사까지 · 팩스 빼기', v.length === 3 && off(v[0], { company: '주식회사 한솔테크', name: '김한솔', title: '대표이사', mobile: '010-1234-5678', tel: '031-123-4567', email: 'hansol@hansoltech.co.kr', address: '경기도 화성시 동탄산단로 123' }).length === 0 && off(v[1], { company: '다움에너지', name: '이미래', title: '대표', mobile: '010-9876-5432' }).length === 0 && v[2].name === '엄마', v)
}
/* ---- 저장 · 첫 인사 · 되돌리기 ---- */
const TODAY = '2026-12-30'
const seed = (list: ClientOpsRecord[]) => {
  failAt = 0
  writes = 0
  store.set(STORAGE_KEYS.operationsClients, JSON.stringify(list))
}
const rec = (over: Record<string, unknown>): ClientOpsRecord => normalizeClientOps({ status: 'waiting', ...over } as unknown as ClientOpsRecord)
const card = (over: Partial<CardRead>): CardRead => ({ ...EMPTY_CARD, ...over })
const row = (key: string, c: Partial<CardRead>): CardRow => ({ key, card: card(c) })
const met = { on: TODAY, place: '상공회의소 조찬모임', greet: true }
{
  seed([rec({ id: 'c1', companyName: '(주)한솔테크', contactName: '김한솔', contactPhone: '010-1111-2222' }), rec({ id: 'c2', companyName: '박미래', contactName: '박미래', contactPhone: '010-3333-4444' }), rec({ id: 'c3', companyName: '옛회사', contactPhone: '010-5555-6666', archivedAt: '2026-01-01T00:00:00Z' })])
  const list = await listClients(null)
  check('이미 있는 업체 — 이름(주식회사 꼴이 달라도)', clientOfCard(card({ company: '한솔테크 주식회사' }), list)?.id === 'c1')
  check('이미 있는 업체 — 사람 이름으로 적어 둔 곳은 번호로', clientOfCard(card({ company: '미래상사', name: '박미래', mobile: '010-3333-4444' }), list)?.id === 'c2')
  check('회사가 다르면 같은 번호여도 새 업체 · 알리기만', clientOfCard(card({ company: '한솔건설', mobile: '010-1111-2222' }), list) === null && samePhoneClient(card({ company: '한솔건설', mobile: '010-1111-2222' }), list)?.id === 'c1')
  check('보관한 업체에는 붙이지 않음', clientOfCard(card({ mobile: '010-5555-6666' }), list) === null)
  const done = await saveCards(null, [row('a', { company: '다움에너지', name: '이다움', title: '대표이사', mobile: '010-7777-8888', email: 'lee@daum.example', address: '경기도 화성시 동탄산단로 12', tel: '031-111-2222' }), row('b', { company: '한솔테크', name: '정과장', title: '과장', mobile: '010-9999-0000' }), row('c', { name: '최혼자', mobile: '010-2222-1111' })], met, TODAY)
  const now = await listClients(null)
  const a = now.find((r) => r.companyName === '다움에너지')
  const b = now.find((r) => r.id === 'c1')
  const c = now.find((r) => r.companyName === '최혼자')
  check('새 잠재고객 — 칸 · 대표 이름(대표 명함일 때) · 유입 경로 · 영업 보드 잠재 고객', !!a && a.contactName === '이다움' && a.representativeName === '이다움' && a.contactEmail === 'lee@daum.example' && a.companyPhone === '031-111-2222' && a.businessAddress.startsWith('경기도 화성시') && a.status === 'waiting' && a.sales?.stage === 'lead' && a.sales?.source === '모임/명함', a)
  check('첫 인사 할 일 — 오늘 · 만난 곳', a?.nextAction === '명함 인사 드리기 — 12/30 상공회의소 조찬모임' && a?.nextActionDueDate === TODAY, a?.nextAction)
  check('다른 분의 명함 — 있던 연락처 그대로 · 메모에 남김', !!b && b.contactName === '김한솔' && b.contactPhone === '010-1111-2222' && b.notes_list.some((n) => n.text.includes('정과장 과장 · 010-9999-0000')), b)
  check('회사 이름이 없으면 그분 이름으로', !!c && c.contactPhone === '010-2222-1111' && c.representativeName === '', c)
  check('넣은 줄마다 어떻게 됐는지', [...done.at.values()].map((x) => x.how).join() === 'added,filled,added')
  const notes = outboundNotices(now, TODAY, '미래컨설팅 홍길동입니다')
  const hello = notes.find((n) => n.clientId === a?.id)
  check('첫 인사 문구 — 만난 곳 · 하지 않은 이야기 0', hello?.kind === 'hello' && /오늘 상공회의소 조찬모임에서 명함을 나누고 인사드려 반가웠습니다/.test(hello.text) && !/말씀하신|상담|제안/.test(hello.text), hello?.text)
  if (a && hello) {
    const sent = withNoticeSent(a, hello, TODAY).record
    check('[보냈어요] → 할 일 끝 · 다시 안 뜸', sent.nextAction === '' && !outboundNotices([sent], TODAY, '').some((n) => n.kind === 'hello'), [sent.nextAction, sent.nextActionDueDate])
  }
  const again = await saveCards(null, [row('a', { company: '다움에너지', name: '이다움', title: '대표이사', mobile: '010-7777-8888' }), row('b', { company: '한솔테크', name: '정과장', title: '과장', mobile: '010-9999-0000' })], met, TODAY)
  check('같은 명함을 또 넣어도 새로 0 · 고침 0', (await listClients(null)).length === 5 && [...again.at.values()].every((x) => x.how === 'same') && again.result.filled.length === 0, [...again.at.values()].map((x) => x.how))
  // 되돌리기 — 그 뒤 고친 곳은 남긴다
  await saveClient({ ...(await listClients(null)).find((r) => r.id === a?.id)!, industry: '태양광' })
  const back = await undoImport(null, done.result)
  const after = await listClients(null)
  check('되돌리기 — 새로 만든 곳은 치우고 · 채운 칸은 비우고 · 그 뒤 고친 곳은 남김', after.some((r) => r.companyName === '다움에너지') && !after.some((r) => r.companyName === '최혼자' && !r.archivedAt) && !after.find((r) => r.id === 'c1')?.notes_list.length, [back, after.map((r) => [r.companyName, r.archivedAt, r.notes_list.length])])
}
{
  // 끊겨도 넣은 곳은 그대로 · 다시 누르면 남은 것만
  seed([])
  const rows = [row('a', { company: '가나상사', mobile: '010-1000-0001' }), row('b', { company: '다라상사', mobile: '010-1000-0002' }), row('c', { company: '마바상사', mobile: '010-1000-0003' })]
  failAt = 2
  let stopped: InstanceType<typeof CardsStopped> | null = null
  await saveCards(null, rows, met, TODAY).catch((e: unknown) => {
    if (e instanceof CardsStopped) stopped = e
  })
  failAt = 0
  const first = (stopped as InstanceType<typeof CardsStopped> | null)?.done
  check('두 번째에서 끊김 — 첫 곳은 들어가고 알려 줌', !!first && [...first.at.keys()].join() === 'a' && (await listClients(null)).length === 1, first && [...first.at.keys()])
  const second = await saveCards(null, rows, met, TODAY)
  check('다시 눌러도 두 벌 0', (await listClients(null)).length === 3 && second.result.added.length === 2)
  await undoImport(null, joinImports(first!.result, second.result))
  check('나눠 넣은 것도 되돌리기 한 번', (await listClients(null)).filter((r) => !r.archivedAt).length === 0)
}
{
  // 계약 고객 · 이미 할 일이 있는 업체 · 인사 끔
  seed([rec({ id: 'k1', companyName: '계약상사', status: 'active' }), rec({ id: 'k2', companyName: '약속상사', nextAction: '2차 미팅', nextActionDueDate: '2027-01-05' })])
  await saveCards(null, [row('a', { company: '계약상사', name: '김담당', mobile: '010-1234-0000' }), row('b', { company: '약속상사', name: '이담당' }), row('c', { company: '새상사' })], { ...met, greet: false }, TODAY)
  const l = await listClients(null)
  check('계약 고객 · 약속이 있는 곳의 다음 할 일은 그대로 · 인사를 끄면 할 일 0', l.find((r) => r.id === 'k1')?.nextAction === '' && l.find((r) => r.id === 'k2')?.nextAction === '2차 미팅' && l.find((r) => r.companyName === '새상사')?.nextAction === '' && l.find((r) => r.id === 'k1')?.contactPhone === '010-1234-0000', l.map((r) => [r.companyName, r.nextAction]))
}
{
  check('할 일 글 ↔ 읽기', JSON.stringify(readCardTodo(cardTodo('2026-12-30', ' 상공회의소에서 '))) === JSON.stringify({ md: '12-30', place: '상공회의소' }) && readCardTodo('명함 인사 드리기 — 1/2')?.place === '' && readCardTodo('명함 만들기') === null)
  check('만난 날 말 — 오늘 · 어제 · 지난번', metLines({ md: '12-30', place: 'A' }, TODAY)[0].startsWith('오늘 A에서') && metLines({ md: '12-29', place: '' }, TODAY)[0].startsWith('어제 명함') && metLines({ md: '12-20', place: 'A' }, TODAY)[0].startsWith('지난번 A에서'))
  check('유입 경로 — 세미나 · 소개 · 그 밖', sourceOfPlace('AI 세미나') === '교육/세미나' && sourceOfPlace('김대표 소개') === '소개' && sourceOfPlace('') === '모임/명함')
}
/* ---- 말 ---- */
{
  const yes = ['명함 등록할게', '오늘 받은 명함 등록해 줘', '명함 3장 등록해 줘', '명함으로 업체 등록해 줘', '명함 찍을게', '명함 사진 넣을게', '받은 명함 저장해 줘']
  const no = ['명함 만들어 줘', '명함 디자인 등록해 줘', '명함은 어떻게 등록해', '명함 문구 넣어 줘', '명함 주문 할 일로 넣어 줘', '명함 등록하지 마', '명함 얼마야', '명함 인사 드렸어']
  const bad = [...yes.filter((q) => !cardAsk(q)), ...no.filter((q) => cardAsk(q))]
  check('명함 등록하라는 말만', bad.length === 0, bad)
  const ctx = { today: TODAY, clients: [{ id: 'c1', companyName: '한솔테크(주)' }], nowMin: 600 } as never
  const path = (q: string) => (planCommand(q, ctx) as { path?: string; kind?: string } | null)?.path ?? (planCommand(q, ctx) as { kind?: string } | null)?.kind ?? ''
  check('길잡이 — 창 열기', yes.every((q) => path(q) === '/sales/board?card=1'), yes.map(path))
  check('길잡이 — 모임에서 만난 분은 유입 경로까지', path('상공회의소 모임에서 만난 한빛푸드 등록해 줘') === '/sales/board?new=1&name=%ED%95%9C%EB%B9%9B%ED%91%B8%EB%93%9C&source=%EB%AA%A8%EC%9E%84%2F%EB%AA%85%ED%95%A8', path('상공회의소 모임에서 만난 한빛푸드 등록해 줘'))
  check('붙인 명함 사진 — 서류함이 아니라 명함 창', cardSaid('이 명함 등록해 줘') && (await docPutOf('new', '이 명함 업체로 등록해 줘', '', [], [])).to === 'card' && (await docPutOf('new', '이 서류로 업체 등록해 줘', '', [], [])).to === 'new')
}
console.log(`card: ${pass} passed · ${fail} failed`)
if (fail) process.exit(1)
