/** D-1044 새해 · 명절 인사 — 언제 · 누구에게 · 뭐라고 · 보낸 뒤 다른 목록에 어떻게 보이나 · 말로 여는 길 */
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

import type { ClientOpsRecord } from '../../types/clientOps'
const G = await import('../greeting')
const M = await import('../greetMark')
const { normalizeClientOps, listClients } = await import('../clientOpsService')
const { withNoticeSent, normalizeNotices, outboundNotices } = await import('../outbound')
const { recontactOf, lastContact } = await import('../recontact')
const { careItemFor, lastTouchOf } = await import('../clientCare')
const { markEachSent } = await import('../noticeSend')
const { smsHref, mobileDigits } = await import('../../lib/smsLink')
const { planCommand } = await import('../command/router')
const { greetAsk } = await import('../command/greetCommand')
const { isPicked, NO_GREET_PREFS } = await import('../../components/ops/greetPrefs')

let pass = 0
let fail = 0
const check = (name: string, ok: boolean, got?: unknown) => {
  if (ok) pass += 1
  else {
    fail += 1
    console.log(`FAIL  ${name}`, got === undefined ? '' : JSON.stringify(got))
  }
}
const T = '2026-12-30'
const rec = (over: Record<string, unknown> = {}): ClientOpsRecord =>
  normalizeClientOps({ id: 'c1', companyName: '한솔테크(주)', representativeName: '박한솔', contactPhone: '010-1111-2222', status: 'active', contract: { signedAt: '2025-03-02', kind: 'service' }, createdAt: '2025-03-02T03:00:00.000Z', updatedAt: '2025-03-02T03:00:00.000Z', ...over } as unknown as ClientOpsRecord)
const year = G.greetSeasonNow(T)!

/* 1. 언제 */
const NOW: [string, string][] = [
  ['2026-12-28', ''],
  ['2026-12-29', 'greet:2027-year'],
  ['2027-01-01', 'greet:2027-year'],
  ['2027-01-07', 'greet:2027-year'],
  ['2027-01-08', ''],
  // 2027 설날 2/7(일) — 연휴 첫날 2/6(토) 닷새 전부터
  ['2027-01-31', ''],
  ['2027-02-01', 'greet:2027-seol'],
  ['2027-02-07', 'greet:2027-seol'],
  ['2027-02-08', ''],
  // 2027 추석 9/15(수) — 연휴 9/14 부터 · 그 앞 9/13 은 평일
  ['2027-09-08', ''],
  ['2027-09-09', 'greet:2027-chuseok'],
  ['2027-09-15', 'greet:2027-chuseok'],
  ['2027-09-16', ''],
  // 2026 추석 9/25(금) 연휴 9/24 부터
  ['2026-09-18', ''],
  ['2026-09-19', 'greet:2026-chuseok'],
  ['2027-06-01', ''],
]
for (const [day, want] of NOW) check(`때 ${day}`, (G.greetSeasonNow(day)?.id ?? '') === want, G.greetSeasonNow(day))
check('다시 일하는 날 — 새해(금) 뒤 월요일', year.back === '2027-01-04', year)
check('다시 일하는 날 — 설(대체공휴일 뒤)', G.greetSeasonNow('2027-02-03')?.back === '2027-02-10', G.greetSeasonNow('2027-02-03'))
check('다시 연락드린다는 한마디', G.backLine(year) === '1월 4일(월)부터 다시 연락드리겠습니다.', G.backLine(year))
check('다음 인사 — 여름에 물으면 추석', G.greetSeasonNext('2027-06-01')?.kind === 'chuseok')
check('명절이라고 하면 새해가 아니라 설', G.greetSeasonNext(T, 'holiday')?.kind === 'seol')
check('추석이라고 하면 추석', G.greetSeasonNext(T, 'chuseok')?.id === 'greet:2027-chuseok')

/* 2. 뭐라고 */
const text = (over: Record<string, unknown>, today = T, season = G.greetSeasonNext(today)!) => G.greetRows([rec(over)], season, today, '미래AI랩 이상호')[0].text
const done = (key: string, at = '2026-10-10T03:00:00.000Z') => ({ services: { [key]: { status: 'done', completedAt: at } } })
check('올해 끝낸 일이 있으면 그 이야기', text(done('venture')).includes('올해 ') && /일을 함께 마무리할 수 있어 감사했습니다/.test(text(done('venture'))), text(done('venture')))
check('해가 바뀐 뒤에는 지난해', text(done('venture'), '2027-01-02').includes('지난해 '), text(done('venture'), '2027-01-02'))
check('해가 바뀐 뒤 바람 — 다가오는 새해가 아니다', !text({}, '2027-01-02').includes('다가오는') && text({}, '2027-01-02').includes('새해에도'))
check('작년에 끝낸 일은 올해 일이 아니다', !text(done('venture', '2025-10-10T03:00:00.000Z')).includes('마무리'))
check('오래된 계약 — 올 한 해도', text({}).includes('올 한 해도 믿고 맡겨 주셔서'), text({}))
check('올해 계약 — 올해 저를', text({ contract: { signedAt: '2026-12-20', kind: 'service' } }).includes('올해 저를 믿고 맡겨 주셔서'))
check('계약일을 모르면 한 해라고 하지 않는다', text({ contract: { signedAt: '', kind: 'service' } }).includes('\n믿고 맡겨 주셔서 감사합니다.'), text({ contract: { signedAt: '', kind: 'service' } }))
check('재작년에 끝난 계약 — 그동안', text({ contract: { signedAt: '2024-01-02', endsAt: '2025-01-01', kind: 'service' } }).includes('그동안 믿고 맡겨 주셔서'), text({ contract: { signedAt: '2024-01-02', endsAt: '2025-01-01', kind: 'service' } }))
check('회사 이름에서 (주) 빼기', text({}).includes('한솔테크에 좋은 일') && !text({}).includes('(주)'), text({}))
check('사람 이름을 업체 이름으로 적은 곳', text({ companyName: '박한솔 대표' }).includes('하시는 일에 좋은 일'), text({ companyName: '박한솔 대표' }))
check('부르는 말 · 보내는 사람', text({}).startsWith('안녕하세요, 박한솔 대표님. 미래AI랩 이상호입니다.'), text({}))
check('금액 · 판정 · 돈 이야기 0', !/원|미수|입금|지원금|한도|가능/.test(text({ ...done('venture'), fees: [{ id: 'f', label: '잔금', amount: 3000000, kind: 'balance' }] }).replace('기원', '')))
const setu = G.greetSeasonNext('2027-02-03')!
const chu = G.greetSeasonNext('2027-09-10')!
check('설 인사', text({}, '2027-02-03', setu).includes('설 명절 가족분들과') && !text({}, '2027-02-03', setu).includes('지난해'), text({}, '2027-02-03', setu))
check('추석 인사 — 새해 복 이야기 0', text({}, '2027-09-10', chu).includes('추석 명절') && !text({}, '2027-09-10', chu).includes('새해'))
const extra = G.greetRows([rec()], year, T, '', null, ' 1월 4일부터 연락드리겠습니다. ')[0].text
check('모두에게 넣을 한마디는 맨 끝 줄', extra.endsWith('\n1월 4일부터 연락드리겠습니다.'), extra)
const { registerCustomServices, BUILTIN_SERVICES } = await import('../../content/clientOpsCatalog')
registerCustomServices([{ ...BUILTIN_SERVICES[0], key: 'custom_x' as never, label: '가지급금 정리', shortLabel: '가지급금 정리' }])
check('이름을 모르거나 남이 보면 곤란한 일 — 이름 없이', text(done('custom_x')).includes('올해 맡겨 주신 일을 함께 마무리할 수 있어') && !text(done('custom_x')).includes('가지급금'), text(done('custom_x')))
check('광고처럼 들리는 한마디', G.soundsAd('무료 상담 이벤트 중입니다') && G.soundsAd('신청하세요') && !G.soundsAd('1월 4일(월)부터 다시 연락드리겠습니다.') && !G.soundsAd('늘 감사합니다'))

/* 3. 누구에게 */
const lead = (id: string, over: Record<string, unknown> = {}) =>
  rec({ id, companyName: `${id} 상사`, representativeName: `김${id}`, contactPhone: `010-2000-${id.charCodeAt(0)}${id.charCodeAt(0)}`.slice(0, 13), status: 'waiting', contract: {}, createdAt: '2026-11-01T03:00:00.000Z', ...over })
const many = [
  rec(),
  rec({ id: 'c2', companyName: '한솔물산' }), // 같은 분 · 같은 번호
  rec({ id: 'c3', companyName: '다른회사', representativeName: '이다른' }), // 번호만 같은 다른 분
  rec({ id: 'c4', companyName: '보관한곳', contactPhone: '010-9', archivedAt: '2026-01-01T00:00:00.000Z' }),
  lead('a', { sales: { stage: 'm1done', movedAt: '2026-11-20T03:00:00.000Z', history: [{ at: '2026-11-20T03:00:00.000Z', from: 'lead', to: 'm1done' }], meetings: [{ id: 'm', at: '2026-11-20T03:00:00.000Z', stage: 'm1done', memo: '' }] } }),
  lead('b'),
  lead('d', { sales: { stage: 'lost', movedAt: '2026-11-20T03:00:00.000Z', history: [{ at: '2026-11-10T03:00:00.000Z', from: 'lead', to: 'm1done' }, { at: '2026-11-20T03:00:00.000Z', from: 'm1done', to: 'lost' }] } }),
]
const rows = G.greetRows(many, year, T, '나')
const of = (id: string) => rows.find((r) => r.ids.includes(id))
check('같은 분은 한 통 — 두 기록', of('c1') === of('c2') && of('c1')?.ids.length === 2 && of('c1')?.name === '한솔테크(주) · 한솔물산', rows.map((r) => [r.ids, r.name]))
check('업체가 둘이면 한 회사 이름만 부르지 않는다', of('c1')!.text.includes('하시는 사업에 좋은 일'), of('c1')?.text)
check('번호만 같은 다른 분은 따로', of('c3')?.ids.length === 1)
check('보관한 업체는 없음', !of('c4'))
check('계약 고객 · 이야기 나눈 분 · 그 밖에', of('c1')?.group === 'client' && of('a')?.group === 'talk' && of('b')?.group === 'other' && of('d')?.group === 'other', rows.map((r) => [r.id, r.group, r.why]))
check('그 밖에인 까닭', of('b')?.why === '아직 연락한 적 없음' && of('d')?.why === '이탈')
check('올해 이야기 나눈 분께', of('a')!.text.includes('올해 시간 내어 말씀 나눠 주셔서 감사했습니다.'), of('a')?.text)
check('이야기 나눈 적 없는 분께 만난 척하지 않는다', !/말씀|맡겨/.test(of('b')!.text), of('b')?.text)
const talkMap = new Map([['b', { last: '2026-12-01', talked: '2026-12-01', open: false }]])
check('업무 일기의 통화도 이야기 나눈 것', G.greetRows(many, year, T, '', talkMap).find((r) => r.id === 'b')?.group === 'talk')
check('순서 — 계약 고객 먼저 · 그 밖에 맨 뒤', rows[0].group === 'client' && rows.at(-1)?.group === 'other')
check('켠 채 · 끈 채', isPicked(NO_GREET_PREFS, of('c1')!) && isPicked(NO_GREET_PREFS, of('a')!) && !isPicked(NO_GREET_PREFS, of('b')!) && isPicked({ ...NO_GREET_PREFS, on: ['b'] }, of('b')!) && !isPicked({ ...NO_GREET_PREFS, off: ['c1'] }, of('c1')!))
const blank = G.greetRows([rec({ id: 'x', representativeName: '', contactName: '' }), rec({ id: 'y', representativeName: '', contactName: '' })], year, T)
check('이름을 모르면 번호가 같아도 합치지 않는다', blank.length === 2)

/* 4. 보낸 뒤 */
const r1 = of('a')!
const notice = G.greetNotice(r1, year, r1.text)
const leadA = many[4]
const marked = withNoticeSent(leadA, notice, T, `${T}T03:00:00.000Z`)
check('기록 열쇠', marked.record.notices?.['greet:2027-year'] === T && marked.record.activity[0].text === '고객에게 안내 보냄 — 새해 인사', marked.record.notices)
check('저장 다듬기가 열쇠를 지킨다', normalizeNotices(marked.record.notices).notices?.['greet:2027-year'] === T && normalizeClientOps(marked.record).notices?.['greet:2027-year'] === T)
check('보낸 표시', G.greetRows([marked.record], year, T)[0].sentOn === T)
check('되돌리면 사라진다', !marked.undo(marked.record).notices?.['greet:2027-year'])
check('인사는 이야기한 것이 아니다(잠재고객)', lastContact(marked.record) === lastContact(leadA), [lastContact(marked.record), lastContact(leadA)])
check('인사 전 — 조용해진 지 40일 → 다시 연락할 곳', recontactOf(leadA, T)?.why === 'talk', recontactOf(leadA, T))
check('인사한 날부터 이레는 권하지 않는다', recontactOf(marked.record, '2027-01-05') === null)
check('이레 뒤에는 원래대로 다시 연락할 곳', recontactOf(marked.record, '2027-01-06')?.why === 'talk')
const quiet = rec({ activity: [], createdAt: '2026-10-01T03:00:00.000Z', contract: { signedAt: '2026-10-01', kind: 'service' } })
const quietSent = withNoticeSent(quiet, G.greetNotice(G.greetRows([quiet], year, T)[0], year, ''), T).record
check('계약 고객은 인사도 챙긴 것 — 조용한 고객 목록에서 빠진다', careItemFor(quiet, T)?.reason === 'quiet' && careItemFor(quietSent, T) === null && lastTouchOf(quietSent).what === '새해 인사', [careItemFor(quiet, T), lastTouchOf(quietSent)])
check('보낼 안내 목록을 늘리지 않는다', !outboundNotices([quiet], T, '').some((n) => n.kind === 'greet'))
check('글자 — 열쇠에서 이름', M.greetWordOf('greet:2027-seol') === '설 인사' && M.isGreetLog('고객에게 안내 보냄 — 추석 인사') && !M.isGreetLog('고객에게 안내 보냄 — 첫 인사'))

/* 5. 같은 분의 두 기록에 한 번에 */
store.set('axmvp.v1.operations_clients', JSON.stringify(many.slice(0, 2)))
const twin = of('c1')!
const res = await markEachSent(twin.ids.map((id) => G.greetNotice(twin, year, twin.text, id)), { workspaceId: null, logOwner: 'me', today: T })
const both = (await listClients(null)).filter((c) => twin.ids.includes(c.id))
check('두 기록에 모두 적힌다', res.saved.length === 2 && both.length === 2 && both.every((c) => c.notices?.['greet:2027-year'] === T), both.map((c) => c.notices))
const { loadSent } = await import('../outboundLog')
await new Promise((r) => setTimeout(r, 300))
check('보낸 글 기록은 한 줄', (await loadSent(null, 'me')).filter((e) => e.kind === 'greet').length === 1)
await res.undo()
check('되돌리면 둘 다', (await listClients(null)).filter((c) => twin.ids.includes(c.id)).every((c) => !c.notices?.['greet:2027-year']))
let threw = false
try {
  await markEachSent([G.greetNotice(twin, year, 'x', 'c1'), G.greetNotice(twin, year, 'x', 'none')], { workspaceId: null, logOwner: '', today: T })
} catch {
  threw = true
}
check('한 곳을 못 적으면 앞서 적은 것도 되돌리고 알린다', threw && !(await listClients(null)).find((c) => c.id === 'c1')?.notices?.['greet:2027-year'])

/* 6. 문자 앱 주소 */
check('휴대폰 번호 · 글', smsHref('010-1111-2222', '안녕 하세요\n반갑') === `sms:01011112222?&body=${encodeURIComponent('안녕 하세요\n반갑')}`)
check('유선 번호 · 빈 번호면 없음', smsHref('02-555-1234', 'x') === '' && smsHref('', 'x') === '' && smsHref(null, 'x') === '')
check('+82 번호', mobileDigits('+82 10-1111-2222') === '01011112222' && mobileDigits('821011112222') === '01011112222')

/* 7. 말로 */
const HEAR: [string, string | null][] = [
  ['새해 인사 보내 줘', 'year'],
  ['새해 인사', 'year'],
  ['고객들한테 새해 인사 보내자', 'year'],
  ['우리 고객들에게 새해 인사 문자 돌려 줘', 'year'],
  ['연말 인사 문구 보여 줘', 'year'],
  ['설 인사 보낼래', 'seol'],
  ['설날 인사 글 써 줘', 'seol'],
  ['추석 인사 돌리자', 'chuseok'],
  ['명절 인사 보내 줘', 'holiday'],
  ['명절 안부 인사 문자 보내 줘', 'holiday'],
  // 받지 않는 말
  ['새해 인사 릴스 대본 써 줘', null],
  ['새해 인사 스레드 글 하나 써 줘', null],
  ['내일 새해 인사 보내기 넣어 줘', null],
  ['새해 인사 보냈어', null],
  ['새해 인사 보내지 마', null],
  ['새해 목표 정리해 줘', null],
  ['인사 노무 자료 보여 줘', null],
  ['첫 인사 문구 줘', null],
  ['새해 정책자금 언제 열려', null],
]
for (const [say, want] of HEAR) check(`말 '${say}'`, greetAsk(say) === want, greetAsk(say))
const cs = [{ id: 'c1', companyName: '한솔테크(주)' }]
const plan = planCommand('고객들한테 새해 인사 보내 줘', { today: T, clients: cs } as never) as { kind?: string; path?: string } | null
check('길잡이 — 인사 창', plan?.kind === 'open' && plan.path === '/?greet=year', plan)
const one = planCommand('한솔테크 새해 인사 문구 써 줘', { today: T, clients: cs } as never) as { path?: string } | null
check('한 곳만 말한 것은 인사 창으로 가로채지 않는다', !one?.path?.includes('greet='), one)

/* D-1079 올해 달라진 것 */
;(await import('./yearNewsCases')).yearNewsCases(check, rec)

// D-1082 해마다 새 서류 받기
;(await import('./yearDocsCases')).runYearDocs(check)
;(await import('./yearNoteCases')).runYearNotes(check)
;(await import('./filingCases')).runFiling(check)
;(await import('./nudgeCases')).runNudge(check)

console.log(`greeting: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
