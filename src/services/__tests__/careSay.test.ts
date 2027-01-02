/** D-1133 같은 글을 두 번 보내지 않는다 — 안부에 담을 것 하나 · 몇 번째 연락인지에 맞는 말 · 오래 안 온 서류는 어떻게 할지 */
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

import type { ClientOpsRecord } from '../../types/clientOps'
const { normalizeClientOps } = await import('../clientOpsService')
const { careItemFor, careMessage, careSayFor, withCareContact, withCareContactFor } = await import('../clientCare')
const { careDates, careSay } = await import('../careSay')
const { resendText, requestProgress, withRequestResent, withRequestDue, isStuck, stuckKey, timesAsked, STUCK_TIMES } = await import('../docRequests')
const { outboundNotices, withNoticeSent } = await import('../outbound')
const { buildDecisions, withDecisionAnswer } = await import('../decisions')
const { buildMonthNews, newsText } = await import('../monthNews')
const { lateFeeAsk } = await import('../feeAsk')

let pass = 0
let fail = 0
const check = (name: string, ok: boolean, got?: unknown) => {
  if (ok) pass += 1
  else {
    fail += 1
    console.log(`FAIL  ${name}`, got === undefined ? '' : JSON.stringify(got))
  }
}
const plus = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
const at = (d: string) => `${d}T03:00:00.000Z`
const rec = (o: Record<string, unknown> = {}): ClientOpsRecord =>
  normalizeClientOps({ id: 'c1', companyName: '새봄푸드', representativeName: '박은영', contactPhone: '010-1111-2222', status: 'active', businessNumber: '123-45-67890', businessCategory: '음식점업', establishedAt: '2022-03-02', createdAt: '2026-10-01T00:00:00Z', updatedAt: '2026-10-01T00:00:00Z', contract: { start: '', signedAt: '2026-12-01' }, ...o }) as ClientOpsRecord
const corp = (o: Record<string, unknown> = {}) => rec({ companyName: '한솔정밀 주식회사', businessNumber: '123-81-12345', corporateNumber: '110111-1234567', businessCategory: '제조업', establishedAt: '2019-05-10', ...o })
const svc = (o: Record<string, unknown>) => ({ status: 'done', dueDate: '', nextStep: '', note: '', startedAt: '2026-12-02T03:00:00Z', completedAt: '2027-04-10T03:00:00Z', waitingSince: null, updatedAt: '2027-04-10T03:00:00Z', ...o })

/* CS1 — 일이 끝난 고객에게 1년 동안 안부 : 달마다 눌러도 같은 글이 없다 */
{
  let r = rec({ services: { policyFund: svc({}) }, care: { lastContactAt: '2027-04-15' } })
  const said: string[] = []
  for (let d = '2027-04-16'; d < '2028-04-16'; d = plus(d, 1)) {
    const item = careItemFor(r, d)
    if (!item || item.reason !== 'quiet') continue
    said.push(careMessage(r, item, d, '이민수'))
    r = withCareContactFor(r, item, d, at(d))
  }
  const body = said.map((t) => t.split('\n').slice(1).join('\n'))
  check('CS1 한 해 동안 안부가 나간다', said.length >= 8, said.length)
  check('CS1 글자까지 같은 글 0', new Set(body).size === body.length, body)
  check('CS1 늘 안부 인사로 시작', said.every((t) => /안부 여쭙니다/.test(t)))
  check('CS1 전하는 것이 늘 하나', said.every((t) => t.split('\n').length <= 6 && t.split('\n').length >= 4), said.map((t) => t.split('\n').length))
  check('CS1 마친 일은 한 번만 여쭙는다', said.filter((t) => /마무리한/.test(t)).length === 1, said)
  check("CS1 '그동안 함께한 일' 은 드물게", said.filter((t) => /함께한 일은/.test(t)).length <= 3 && said.some((t) => /함께한 일은/.test(t)), said.length)
  check('CS1 부가세 · 종합소득세 날이 그 날짜로', said.some((t) => /7월 26일\(월\)까지 부가세 신고/.test(t)) && /11월 30일\(화\)까지 종합소득세 중간예납/.test(careSay(rec(), '2027-11-05')?.text ?? ''), careSay(rec(), '2027-11-05'))
  check('CS1 금액 · 물음표 · 판정 말 0', said.every((t) => !/만원|억|판정|예상|가능성|대출|승계|가지급금|\?/.test(t)), said)
  check('CS1 마지막 연락 · 말한 것이 같이 남는다', !!r.care?.lastContactAt && Object.keys(r.care?.said ?? {}).length >= 8, r.care)
}

/* CS2 — 그 회사에 오는 날만 */
{
  const ids = (r: ClientOpsRecord, a: string, b: string) => careDates(r, a, b).map((d) => `${d.date} ${d.name}`)
  check('CS2 개인 음식점 7월', ids(rec(), '2027-07-01', '2027-08-10').join() === '2027-07-26 부가세 신고', ids(rec(), '2027-07-01', '2027-08-10'))
  check('CS2 결산월을 모르는 법인은 법인세를 말하지 않는다', !ids(corp(), '2027-03-01', '2027-04-10').some((x) => /법인세/.test(x)), ids(corp(), '2027-03-01', '2027-04-10'))
  const dec = corp({ customFields: [{ id: 'x', label: '결산월', value: '12월' }] })
  check('CS2 12월 결산 법인은 3월 말', ids(dec, '2027-03-01', '2027-04-10').some((x) => /^2027-03-31 법인세/.test(x)), ids(dec, '2027-03-01', '2027-04-10'))
  check('CS2 법인인지 개인인지 모르면 없음', careDates(rec({ companyName: '새봄', businessNumber: '' }), '2027-07-01', '2027-08-10').length === 0)
  const free = rec({ companyName: '새봄의원', businessCategory: '보건업', businessItem: '의원' })
  check('CS2 부가세를 안 내는 곳에는 부가세 이야기 0', !ids(free, '2027-07-01', '2027-08-10').some((x) => /부가세/.test(x)), ids(free, '2027-07-01', '2027-08-10'))
  check('CS2 업종을 모르면 부가세를 말하지 않는다', !ids(rec({ businessCategory: '' }), '2027-07-01', '2027-08-10').some((x) => /부가세/.test(x)))
  const may = careSay(rec(), '2027-05-03')
  check('CS2 개인 종합소득세 — 성실신고는 괄호로', /5월 31일\(월\)까지 종합소득세 신고가 있습니다\(성실신고확인 대상이시면 6월 30일까지\)/.test(may?.text ?? ''), may)
  check('CS2 신고 전 확인 글을 이미 드렸으면 되풀이하지 않는다', !/종합소득세 신고/.test(careSay(rec({ notices: { 'greet:2026-tax': '2027-04-20' } }), '2027-05-03')?.text ?? ''), careSay(rec({ notices: { 'greet:2026-tax': '2027-04-20' } }), '2027-05-03'))
  check('CS2 새로 뽑을 계획을 이미 들었으면 또 여쭙지 않는다', careSay(rec({ hirePlans: [{ id: 'hp1', kind: 'youth', count: 1, when: '2027-10', status: 'planned', saidAt: '2027-03-01', updatedAt: '2027-03-01T00:00:00Z' }] }), '2027-04-02')?.key !== 'ask:hire')
}

/* CS3 — 재계약 : 몇 번째 연락인지 */
{
  let r = corp({ contract: { start: '', signedAt: '2026-01-13', termFrom: '2026-01-13', endsAt: '2027-01-12' } })
  const days: string[] = []
  const texts: string[] = []
  const rows: string[] = []
  for (let d = '2026-12-10'; d < '2027-02-20'; d = plus(d, 1)) {
    const item = careItemFor(r, d)
    if (!item || item.reason !== 'renewal') continue
    days.push(d)
    rows.push(item.text)
    texts.push(careMessage(r, item, d, '이민수').split('\n').slice(1).join('\n'))
    r = withCareContactFor(r, item, d, at(d))
  }
  const gaps = days.slice(1).map((d, i) => Math.round((Date.parse(d) - Date.parse(days[i])) / 86_400_000))
  check('CS3 재계약 글이 모두 다르다', texts.length >= 4 && new Set(texts).size === texts.length, texts)
  check('CS3 처음 이레 · 그 뒤 두 주', gaps[0] === 7 && gaps.slice(1, 3).every((g) => g === 14), { days, gaps })
  check("CS3 둘째는 '지난번에 말씀드린'", /^지난번에 말씀드린 다음 계약 이야기로/.test(texts[1] ?? ''), texts[1])
  check('CS3 셋째부터 줄에 전화로', !/전화로/.test(rows[1]) && /2번 연락드렸어요, 전화로 여쭤볼 때/.test(rows[2] ?? ''), rows)
  check('CS3 재계약하면 새 끝나는 날부터 다시 첫 글', (() => {
    const next = normalizeClientOps({ ...r, contract: { ...r.contract, termFrom: '2027-01-13', endsAt: '2028-01-12' } }) as ClientOpsRecord
    const item = careItemFor({ ...next, care: { ...next.care, snoozeUntil: undefined } }, '2027-12-20')
    return !!item && /그동안 믿고 맡겨 주셔서/.test(careMessage(next, item, '2027-12-20', '이민수'))
  })())
}

/* CS4 — 저장 */
{
  const r = rec({ care: { lastContactAt: '2027-01-02', said: { sum: '2027-01-02', 'ask:hire': '2027-01-02', bad: '어제', ['x'.repeat(200)]: '2027-01-02' } } })
  check('CS4 바른 것만 남는다', JSON.stringify(r.care?.said) === JSON.stringify({ sum: '2027-01-02', 'ask:hire': '2027-01-02' }), r.care)
  check('CS4 연락만 적는 저장도 말한 것을 지우지 않는다', JSON.stringify(withCareContact(r, '2027-02-02').care) === JSON.stringify({ lastContactAt: '2027-02-02', said: r.care?.said }), withCareContact(r, '2027-02-02').care)
  check('CS4 없던 기록은 예전 그대로', JSON.stringify(rec({ care: { lastContactAt: '2027-01-02' } }).care) === JSON.stringify({ lastContactAt: '2027-01-02' }))
  const item = careItemFor(rec({ care: { lastContactAt: '2027-02-01' } }), '2027-04-02')
  check('CS4 줄에 이번 글에 담길 것을 미리', !!item && !!careSayFor(rec({ care: { lastContactAt: '2027-02-01' } }), item, '2027-04-02')?.label)
}

/* CS5 — 서류 : 몇 번째 부탁인지 · 네 번 뒤엔 어떻게 할지 */
{
  const req = { id: 'dr1', sentAt: '2027-01-05', sentAtIso: '2027-01-05T03:00:00Z', title: '', items: [{ key: null, label: '부가가치세 과세표준증명', where: '' }, { key: null, label: '사업자등록증', where: '' }] }
  let r = rec({ docRequests: [req] })
  const texts: string[] = []
  const days: string[] = []
  for (let d = '2027-01-06'; d < '2027-08-01'; d = plus(d, 1)) {
    const n = outboundNotices([r], d, '이민수').find((x) => x.kind === 'docs')
    if (!n) continue
    days.push(d)
    texts.push(n.text)
    r = withNoticeSent(r, n, d, at(d)).record
  }
  check('CS5 네 번까지만 부탁한다', days.length === STUCK_TIMES && timesAsked(r.docRequests![0]) === STUCK_TIMES, { days, again: r.docRequests })
  check('CS5 첫 글에는 군말 없이 · 둘째는 되는 것부터 · 셋째는 어려운 서류', !/번거로우시면|준비하기 어려운/.test(texts[0]) && /되는 것부터 하나씩/.test(texts[1]) && /어떤 것인지만 답장/.test(texts[2]), texts)
  check('CS5 세무사무소에 보낼 긴 글은 한 번 걸러', /\[세무사무소에/.test(texts[0]) && !/\[세무사무소에/.test(texts[1]), texts.map((t) => /\[세무사무소에/.test(t)))
  const day = plus(days[3], 1)
  const ask = buildDecisions(r, day, []).find((x) => x.id.startsWith('doc:stuck:'))
  check('CS5 확인할 것에서 묻는다', !!ask && /4번 다시 부탁했는데 아직이에요/.test(ask.title) && ask.id === stuckKey(r.docRequests![0]), ask)
  const wait = withDecisionAnswer(r, ask!, 'yes', [], at(day))
  check('CS5 [더 기다릴게요] 면 때가 되어 한 번 더', !isStuck(wait, wait.docRequests![0]) && (() => {
    for (let d = day; d < plus(day, 40); d = plus(d, 1)) if (outboundNotices([wait], d, '이민수').some((x) => x.kind === 'docs')) return true
    return false
  })())
  check('CS5 그 뒤에도 안 오면 다시 묻는다', isStuck(wait, withRequestResent(wait, 'dr1', plus(day, 20)).docRequests![0]))
  const no = withDecisionAnswer(r, ask!, 'no', [], at(day))
  check('CS5 [안 받기로] 면 기다리지 않는다', requestProgress(no, no.docRequests![0], day).pending.length === 0 && !outboundNotices([no], plus(day, 30), '이민수').some((x) => x.kind === 'docs') && !buildDecisions(no, plus(day, 30), []).some((x) => x.id.startsWith('doc:stuck:')), no.docRequests)
  // 되돌리기 · 같은 날 두 번 · 새 약속
  const one = rec({ docRequests: [req] })
  const n1 = outboundNotices([one], '2027-01-10', '이민수').find((x) => x.kind === 'docs')!
  const sent = withNoticeSent(one, n1, '2027-01-10', at('2027-01-10'))
  check('CS5 [보냈어요] 되돌리면 횟수도 되돌아온다', timesAsked(sent.record.docRequests![0]) === 1 && timesAsked(sent.undo(sent.record).docRequests![0]) === 0, sent.undo(sent.record).docRequests)
  check('CS5 같은 날 두 번 눌러도 한 번', timesAsked(withRequestResent(withRequestResent(one, 'dr1', '2027-01-10'), 'dr1', '2027-01-10').docRequests![0]) === 1)
  check('CS5 횟수를 적기 전의 기록은 다시 부탁한 날이 있으면 한 번', timesAsked({ resentAt: '2027-01-10' }) === 1 && timesAsked({}) === 0)
  check('CS5 언제까지 주시겠다고 하시면 처음부터', timesAsked(withRequestDue(r, 'dr1', '2027-08-20').docRequests![0]) === 0)
  check('CS5 저장해도 횟수가 남는다', timesAsked((normalizeClientOps(r) as ClientOpsRecord).docRequests![0]) === STUCK_TIMES)
  check('CS5 서류 하나뿐이면 언제쯤 될지만', /언제쯤 될지만 알려 주셔도/.test(resendText(rec(), { ...req, items: [req.items[1]], resentAt: '2027-01-10', again: 1 } as never, '2027-01-20', '이민수')))
}

/* CS6 — 입금 : 첫 글 · 다시 · 오래 */
{
  const a = lateFeeAsk('자문료', 330_000, '2027-01-10')
  const b = lateFeeAsk('자문료', 330_000, '2027-01-10', true)
  const c = lateFeeAsk('자문료', 330_000, '2027-01-10', true, true)
  check('CS6 세 글이 모두 다르다', new Set([a, b, c]).size === 3 && /혹시 이미 보내셨다면 알려 주세요/.test(a) && /언제쯤 가능하실지만/.test(b) && /통화 편하신 때/.test(c), [a, b, c])
  check('CS6 금액 · 날짜는 그대로', [b, c].every((t) => /자문료 33만원/.test(t) && /1월 10일\(일\)/.test(t)), [b, c])
}

/* CS7 — 이번 달 한 일 : 조용한 달에도 그 회사에 오는 날 · 앞달에 한 일은 그렇게 */
{
  const r = rec({ fees: [{ id: 'm6', label: '자문료 6월분', amount: 330000, dueDate: '2027-06-10', receivedAt: '2027-06-10', note: '', monthly: 'mk1' }] })
  const lines = buildMonthNews(r, [], '2027-06-25', '2027-06').lines
  check('CS7 7월 부가세가 앞으로 챙길 일에', lines.some((l) => l.group === 'next' && l.on && l.text === '부가세 신고 (7/26까지) — 신고에 쓸 자료 챙겨 두시기'), lines)
  check("CS7 지금 하는 일이 없으면 '앞으로 챙길 일을'", /앞으로 챙길 일을 정리해 드립니다/.test(newsText(r, lines.filter((l) => l.id.startsWith('year:')), '2027-06', '이민수')))
  const old = [{ group: 'did' as const, text: '벤처인증 마무리 (7/28)' }]
  check("CS7 7월에 한 일을 '8월에 한 일' 이라고 하지 않는다", /\[지난 소식 뒤에 한 일\]/.test(newsText(r, old, '2027-08', '이민수')) && /\[7월에 한 일\]/.test(newsText(r, old, '2027-07', '이민수')))
}

console.log(`\ncare-say: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
