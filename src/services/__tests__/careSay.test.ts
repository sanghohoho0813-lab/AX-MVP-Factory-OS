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
const { careAgainOn, careItemFor, careMessage, careSayFor, withCareContact, withCareContactFor } = await import('../clientCare')
const { withRenewal } = await import('../contractRenewal')
const { withDatedPromises } = await import('../promisedDocs')
const { setWaitingUploads } = await import('../uploadWaiting')
const { careDates, careSay } = await import('../careSay')
const { resendText, requestProgress, withRequestResent, withRequestDue, isStuck, stuckKey, timesAsked, STUCK_TIMES } = await import('../docRequests')
const { outboundNotices, withNoticeSent, withNoticeUnsent } = await import('../outbound')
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
  // 네 번째를 부탁한 지 사흘 안에는 묻지 않는다
  check('CS5 방금 부탁한 것은 묻지 않는다', !buildDecisions(r, plus(days[3], 1), []).some((x) => x.id.startsWith('doc:stuck:')))
  const day = plus(days[3], 3)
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
  const b = lateFeeAsk('자문료', 330_000, '2027-01-10', 1)
  const c = lateFeeAsk('자문료', 330_000, '2027-01-10', 2)
  check('CS6 세 글이 모두 다르다', new Set([a, b, c]).size === 3 && /혹시 이미 보내셨다면 알려 주세요/.test(a) && /언제쯤 가능하실지만/.test(b) && /통화 편하신 때/.test(c), [a, b, c])
  check('CS6 금액 · 날짜는 그대로', [b, c].every((t) => /자문료 33만원/.test(t) && /1월 10일\(일\)/.test(t)), [b, c])
}

/* CS7 — 이번 달 한 일 : 조용한 달에도 그 회사에 오는 날 · 앞달에 한 일은 그렇게 */
{
  const r = rec({ fees: [{ id: 'm6', label: '자문료 6월분', amount: 330000, dueDate: '2027-06-10', receivedAt: '2027-06-10', note: '', monthly: 'mk1' }] })
  const lines = buildMonthNews(r, [], '2027-06-25', '2027-06').lines
  check('CS7 7월 부가세가 앞으로 챙길 일에 — 개인은 간이과세자일 수 있어 꺼 둔 채', lines.some((l) => l.group === 'next' && !l.on && /간이과세자/.test(l.why ?? '') && l.text === '부가세 신고 (7/26까지) — 신고에 쓸 자료 챙겨 두시기'), lines)
  const big = corp({ businessItem: '자동차 부품 제조', fees: [{ id: 'm6', label: '자문료 6월분', amount: 330000, dueDate: '2027-06-10', receivedAt: '2027-06-10', note: '', monthly: 'mk1' }] })
  check('CS7 법인은 켠 채', buildMonthNews(big, [], '2027-06-25', '2027-06').lines.some((l) => l.on && /^부가세 신고 \(7\/26까지\)/.test(l.text)))
  check('CS7 예정신고는 고지서 이야기로', buildMonthNews(big, [], '2027-09-26', '2027-09').lines.some((l) => /부가세 예정신고 \(10\/25까지\) — 고지서를 받으셨으면 그대로/.test(l.text)), buildMonthNews(big, [], '2027-09-26', '2027-09').lines.map((l) => l.text))
  check('CS7 안부로 이미 말씀드린 날은 되풀이하지 않는다', !buildMonthNews({ ...big, care: { said: { 'day:vat3:2027': '2027-06-23' } } } as never, [], '2027-06-26', '2027-06').lines.some((l) => /부가세/.test(l.text)))
  const wait = [{ group: 'did' as const, text: '청년창업사관학교 신청서 접수 (12/20) · 결과 1/20 발표 예정' }]
  check("CS7 다음 달 발표 예정일을 '지난 소식 뒤' 로 세지 않는다", /\[12월에 한 일\]/.test(newsText(r, wait, '2026-12', '이민수')), newsText(r, wait, '2026-12', '이민수'))
  check("CS7 지금 하는 일이 없으면 '앞으로 챙길 일을'", /앞으로 챙길 일을 정리해 드립니다/.test(newsText(r, lines.filter((l) => l.id.startsWith('year:')), '2027-06', '이민수')))
  const old = [{ group: 'did' as const, text: '벤처인증 마무리 (7/28)' }]
  check("CS7 7월에 한 일을 '8월에 한 일' 이라고 하지 않는다", /\[지난 소식 뒤에 한 일\]/.test(newsText(r, old, '2027-08', '이민수')) && /\[7월에 한 일\]/.test(newsText(r, old, '2027-07', '이민수')))
}

/* CS8 — 독립 검토에서 나온 것 : 틀리게 말하지 않는다 */
{
  for (const work of ['도소매업 · 정육점', '소매업 · 과일, 채소', '소매 · 도서', '도매 · 농산물', '부동산 · 주택임대', '소매 · 쌀', '소매업 꽃집', '운송업 · 시내버스', '도매 · 한우', '돼지고기 도소매', '닭고기 유통', '버섯 재배', '양파 도매', '인삼 판매', '콩나물 제조', '김 가공 판매', '소금 제조', '새우 도매', '젓갈 판매', '양봉', '정미소', '화원', '산부인과', '장의사', '국민주택 건설', '데이케어센터', '재가방문센터', '기타 서비스', ''])
    check(`CS8 부가세를 안 낼 수 있는 곳(${work})에는 말하지 않는다`, !careDates(rec({ businessCategory: work }), '2027-07-01', '2027-08-10').some((d) => /부가세/.test(d.name)))
  for (const work of ['음식점업 · 정육식당', '음식점 · 쌀국수', '가구 소매 · 책상', '제조업 · 금속가공', '생선구이 전문점', '소프트웨어 개발', '인테리어 공사', '자동차 부품 제조'])
    check(`CS8 과세가 뚜렷한 곳(${work})은 그대로`, careDates(rec({ businessCategory: work }), '2027-07-01', '2027-08-10').some((d) => /부가세/.test(d.name)))
  const june = (at2: string, from: string, until: string, settle: string) => careDates(corp({ establishedAt: at2, customFields: [{ id: 'cf1', label: '결산월', value: settle }] }), from, until).find((d) => /^법인세 신고/.test(d.name))?.text ?? ''
  const t1 = june('2019-05-10', '2027-09-05', '2027-10-10', '6월')
  check("CS8 6월 결산 법인에 '지난해' 라고 하지 않는다", !t1 || (/이번에 신고하는 한 해 동안/.test(t1) && !/지난해/.test(t1)), t1)
  const t2 = june('2019-05-10', '2027-03-05', '2027-04-10', '12월')
  check("CS8 12월 결산 법인은 '지난해'", /지난해에 늘어난 직원/.test(t2), t2)
}

/* CS9 — 조금씩 보내 주는 고객 · 나눈 요청 · 완료 고객 · 사흘 쉬기 */
{
  const item = (label: string, doneAt = '') => ({ key: null, label, where: '', ...(doneAt ? { doneAt } : {}) })
  const req = (o: Record<string, unknown> = {}) => ({ id: 'dr1', sentAt: '2027-01-05', sentAtIso: '2027-01-05T03:00:00Z', title: '', items: [item('재무제표'), item('4대보험 가입자명부'), item('정관'), item('주주명부')], ...o })
  let r = rec({ docRequests: [req()] })
  for (const [i, d] of ['2027-01-07', '2027-01-09', '2027-01-11'].entries()) {
    const q = r.docRequests![0]
    r = { ...r, docRequests: [{ ...q, items: q.items.map((it, n) => (n === i ? { ...it, doneAt: d } : it)) }] } as ClientOpsRecord
    const n = outboundNotices([r], d, '').find((x) => x.kind === 'got')
    check(`CS9 ${d} 받았다고 알린다`, !!n)
    if (n) r = withNoticeSent(r, n, d, at(d)).record
  }
  check('CS9 답을 주시는 분은 재촉 횟수가 쌓이지 않는다', timesAsked(r.docRequests![0]) === 0 && !isStuck(r, r.docRequests![0]), r.docRequests)
  const late = outboundNotices([r], '2027-01-20', '').find((x) => x.kind === 'docs')
  check('CS9 남은 것은 다시 부탁할 수 있다', !!late, outboundNotices([r], '2027-01-20', '').map((x) => x.title))
  // 네 번 부탁한 뒤 하나가 왔다
  const four = req({ resentAt: '2027-02-01', again: 4, items: [item('재무제표', '2027-02-03'), item('정관')] })
  check('CS9 마지막으로 부탁한 뒤 하나라도 왔으면 멈춘 것이 아니다', !isStuck(rec({ docRequests: [four] }), rec({ docRequests: [four] }).docRequests![0]))
  // 완료 고객
  const stuck = req({ resentAt: '2027-02-01', again: 4 })
  for (const status of ['active', 'waiting', 'completed'])
    check(`CS9 ${status} 고객도 어떻게 할지 묻는다`, buildDecisions(rec({ status, docRequests: [stuck] }), '2027-02-10', []).some((x) => x.id.startsWith('doc:stuck:')))
  // 주시기로 한 날
  const due = rec({ docRequests: [req({ dueOn: '2027-02-25', again: 4 })] })
  check('CS9 주시기로 한 날이 남았으면 묻지 않는다', !buildDecisions(due, '2027-02-13', []).some((x) => x.id.startsWith('doc:stuck:')))
  const split = withDatedPromises(rec({ docRequests: [req({ again: 4, resentAt: '2027-02-10' })] }), [{ name: '재무제표', due: '2027-02-25', dueWord: '', from: '', sure: true }] as never, at('2027-02-12'))
  const cut = (split.docRequests ?? []).find((q) => q.dueOn === '2027-02-25')
  check('CS9 날을 나눠 받은 서류는 처음부터 센다', !!cut && timesAsked(cut) === 0, split.docRequests)
  // 올리신 서류가 기다리는 동안
  setWaitingUploads(new Map([['c1', 1]]))
  check('CS9 올리신 것을 아직 안 넣었으면 묻지 않는다', !buildDecisions(rec({ docRequests: [stuck] }), '2027-02-10', []).some((x) => x.id.startsWith('doc:stuck:')))
  setWaitingUploads(new Map())
  // 사흘 쉬기
  const two = rec({ docRequests: [req({ id: 'a', resentAt: '2027-02-12', again: 4 }), req({ id: 'b', sentAt: '2027-02-05', sentAtIso: '2027-02-05T03:00:00Z', items: [item('특허증')] })] })
  check('CS9 네 번째를 부탁한 다음 날 다른 서류를 또 재촉하지 않는다', !outboundNotices([two], '2027-02-13', '').some((x) => x.kind === 'docs') && outboundNotices([two], '2027-02-16', '').some((x) => x.kind === 'docs'), outboundNotices([two], '2027-02-16', '').map((x) => x.title))
  // 월간 알림
  const news = buildMonthNews(rec({ docRequests: [stuck], fees: [{ id: 'm6', label: '자문료 2월분', amount: 330000, dueDate: '2027-02-10', receivedAt: '2027-02-10', note: '', monthly: 'mk1' }] }), [], '2027-02-26', '2027-02').lines
  check('CS9 멈춘 서류는 월간 알림에서도 꺼 둔 채', news.some((l) => l.id === 'ask:stuck' && !l.on) && !news.some((l) => l.id === 'ask:docs'), news.filter((l) => l.group === 'ask'))
  // 되돌리기 — 같은 날 다시 요청(2번) 뒤 '받았어요' 를 보냈다가 되돌림
  const same = rec({ docRequests: [req({ resentAt: '2027-02-10', again: 2, items: [item('재무제표', '2027-02-10'), item('정관')] })] })
  const g = outboundNotices([same], '2027-02-10', '').find((x) => x.kind === 'got')!
  const s = withNoticeSent(same, g, '2027-02-10', at('2027-02-10'))
  check('CS9 되돌리면 횟수도 그 전 값으로', timesAsked(s.record.docRequests![0]) === 0 && timesAsked(s.undo(s.record).docRequests![0]) === 2 && s.undo(s.record).docRequests![0].resentAt === '2027-02-10', s.undo(s.record).docRequests)
  const saved = normalizeClientOps(JSON.parse(JSON.stringify(s.record))) as ClientOpsRecord
  check('CS9 저장했다 읽은 뒤에도 되돌려진다', timesAsked(withNoticeUnsent(saved, saved.activity[0].id).docRequests![0]) === 2, saved.activity[0])
}

/* CS10 — 되풀이되던 글 : 밀린 돈 · 재계약 제안서 · 석 달 뵙기 · 자금만 도와드린 고객 */
{
  const run = (start: ClientOpsRecord, from: string, until: string, kind: string) => {
    let r = start
    const out: string[] = []
    for (let d = from; d < until; d = plus(d, 1)) {
      const n = outboundNotices([r], d, '이민수').find((x) => x.kind === kind)
      if (!n) continue
      out.push(n.text)
      r = withNoticeSent(r, n, d, at(d)).record
    }
    return out
  }
  const near = (list: string[]) => list.every((t, i) => i === 0 || t !== list[i - 1])
  const fee = (id: string, label: string, amount: number, dueDate: string) => ({ id, label, amount, dueDate, receivedAt: '', note: '' })
  const two = run(rec({ fees: [fee('f1', '계약금', 1_000_000, '2027-01-10'), fee('f2', '중도금', 2_000_000, '2027-01-12')] }), '2027-01-13', '2027-04-15', 'fee')
  check('CS10 밀린 돈 둘 — 이어서 같은 글 0', two.length >= 5 && near(two) && new Set(two).size >= 5, { n: two.length, u: new Set(two).size, two })
  check('CS10 첫 글은 예전 그대로', /입금 부탁드릴 것이 2건 있어 한 번에 안내드립니다/.test(two[0]))
  const one = run(rec({ fees: [fee('f1', '잔금', 3_000_000, '2027-01-10')] }), '2027-01-11', '2027-04-15', 'fee')
  check('CS10 밀린 돈 하나 — 이어서 같은 글 0', one.length >= 5 && near(one) && new Set(one).size >= 5, { n: one.length, one })
  const slow = run(rec({ fees: [fee('f1', '잔금', 3_000_000, '2027-01-10')] }), '2027-01-22', '2027-03-15', 'fee')
  check('CS10 첫 글을 늦게 보내도 둘째는 언제쯤인지만', /언제쯤 가능하실지만/.test(slow[1] ?? ''), slow[1])
  // 재계약 제안서를 드린 뒤
  const care = (start: ClientOpsRecord, from: string, until: string) => {
    let r = start
    const out: { d: string; row: string; text: string }[] = []
    for (let d = from; d < until; d = plus(d, 1)) {
      const it = careItemFor(r, d)
      if (!it) continue
      out.push({ d, row: it.text, text: careMessage(r, it, d, '이민수') })
      r = withCareContactFor(r, it, d, at(d))
    }
    return { out, r }
  }
  const ren = care(rec({ contract: { start: '', signedAt: '2026-01-13', endsAt: '2027-01-12' }, notices: { 'renew:2027-01-12': '2026-12-15' } }), '2026-12-16', '2027-02-15').out.filter((x) => /제안서|재계약/.test(x.row))
  check('CS10 제안서를 드린 뒤에도 글이 모두 다르다', ren.length >= 4 && new Set(ren.map((x) => x.text)).size === ren.length, ren)
  check('CS10 두 번 여쭌 뒤에는 줄에 전화로', /전화로 여쭤볼 때/.test(ren[2]?.row ?? '') && !/전화로/.test(ren[1]?.row ?? ''), ren.map((x) => x.row))
  // 다섯 번째 뒤 — 알림 글이 거짓이 되지 않게
  let last = rec({ contract: { start: '', signedAt: '2026-01-13', endsAt: '2027-01-12' } })
  const said: string[] = []
  for (let d = '2026-12-14'; d < '2027-02-15'; d = plus(d, 1)) {
    const it = careItemFor(last, d)
    if (it?.reason !== 'renewal') continue
    const again = careAgainOn(last, it, d)
    last = withCareContactFor(last, it, d, at(d))
    said.push(again)
    if (again) check(`CS10 '${again}에 다시' 라고 했으면 그날 뜬다`, careItemFor(last, again)?.reason === 'renewal', again)
  }
  check('CS10 마지막에는 더 띄우지 않는다고', said.at(-1) === '', said)
  // 재계약 뒤에도 말한 것이 남는다
  const kept = withRenewal(rec({ contract: { start: '', signedAt: '2026-01-13', endsAt: '2027-01-12' }, care: { lastContactAt: '2026-12-20', said: { 'done:policyFund@2026-11-20': '2026-12-20' } } }), '2028-01-12', '2027-01-02')
  check('CS10 재계약해도 말한 것은 남는다', kept.care?.said?.['done:policyFund@2026-11-20'] === '2026-12-20' && kept.care?.lastContactAt === '2027-01-02', kept.care)
  // 자금만 도와드린 고객
  const fund = care(rec({ care: { lastContactAt: '2027-01-15' }, fundingApplications: [{ id: 'fa1', programName: '청년전용창업자금', status: 'executed', executedAmount: 100_000_000, executedAt: '2026-12-20', submittedAt: '2026-11-20' }] }), '2027-02-10', '2027-07-10').out
  check('CS10 자금 확보 이야기도 다섯 달에 한 번', fund.length >= 4 && fund.filter((x) => /자금 확보/.test(x.text)).length === 1, fund.map((x) => x.text))
}

console.log(`\ncare-say: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
