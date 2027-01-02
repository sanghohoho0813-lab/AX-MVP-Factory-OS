/** D-1134 만난 뒤 한 통 — 기록에 있는 것만 · 서류와 다음 약속을 한 글로 · 같은 날 두 통이 나가지 않게 */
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
const { withActivity } = await import('../clientOpsActivity')
const { withPromisedDocs } = await import('../promisedDocs')
const { withScenarioAnswer } = await import('../scenarioAnswers')
const { newDocRequest, withDocRequest } = await import('../docRequests')
const { metNotice, outboundNotices, withNoticeSent, NOTICE_KIND_WORD } = await import('../outbound')
const { lastMet } = await import('../metLetter')
const { clientAsk, clientTextResult } = await import('../command/clientCommand')
const { withMeetingNote } = await import('../salesMeeting')
const { setWaitingUploads } = await import('../uploadWaiting')

let pass = 0
let fail = 0
const check = (name: string, ok: boolean, got?: unknown) => {
  if (ok) pass += 1
  else {
    fail += 1
    console.log(`FAIL  ${name}`, got === undefined ? '' : JSON.stringify(got))
  }
}
const at = (d: string) => `${d}T06:00:00.000Z`
const rec = (o: Record<string, unknown> = {}): ClientOpsRecord =>
  normalizeClientOps({ id: 'c1', companyName: '새봄푸드', representativeName: '박은영', contactPhone: '010-1111-2222', status: 'waiting', createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z', ...o }) as ClientOpsRecord
const did = (r: ClientOpsRecord, md: string, name: string, day: string) => withActivity(r, 'appt', `약속 · ${md} ${name} — 했어요`, null, at(day))
const doc = (name: string, due = '') => ({ name, due, dueWord: '', from: '', sure: true }) as never
const met = (r: ClientOpsRecord, today: string) => metNotice(r, today, '미래AI랩 김하늘')
const T = '2027-03-03'

/* ML1 — 만남 · 서류 · 다음 약속 · 들은 계획 */
{
  let r = did(rec({ nextAction: '2차 미팅 · 오후 2시', nextActionDueDate: '2027-03-11' }), '3/3', '1차 미팅', T)
  r = withPromisedDocs(r, [doc('재무제표', '2027-03-08'), doc('고용보험 명부', '2027-03-08')], { id: 'q1', from: '1차 미팅', met: T, at: at(T) })
  r = withScenarioAnswer(r, 'hireYouth', 'yes', at(T))
  r = withScenarioAnswer(r, 'loan', 'yes', at(T))
  const n = met(r, T)
  check('ML1a 오늘 만난 분께 드릴 글이 나온다', !!n && n.kind === 'met' && n.key === 'c1|met:2027-03-03', n)
  const t = n?.text ?? ''
  check('ML1b 첫 줄은 인사 · 둘째 줄은 감사', /^.*안녕하세요/.test(t) && t.includes('오늘 시간 내어 말씀 나눠 주셔서 감사합니다.'), t)
  check('ML1c 서류는 말씀하신 날과 함께', /1\. 재무제표 \(3월 8일\(월\)까지\)/.test(t) && /2\. .*명부/.test(t), t)
  check('ML1d 다음에 뵐 날 · 시각 · 약속 이름', t.includes('[다음에 뵐 날]') && /3월 11일\(목\) 오후 2시 · 2차 미팅/.test(t), t)
  check('ML1e 남이 봐도 되는 계획만 — 가지급금은 글에 없다', t.includes('청년 채용 계획은 잘 적어 두었습니다') && !/가지급금/.test(t), t)
  check('ML1f 금액 · 판정 · 내부 말 0', !/만\s?원|판정|가능성|예상|메모|영업|반응|\?/.test(t), t)
  check('ML1g 제목', n?.title === '오늘 만남 · 감사 인사 · 서류 2가지 · 다음 3/11', n?.title)
  const list = outboundNotices([r], T, '미래AI랩')
  check('ML1h 보낼 안내에 한 줄 — 서류 재촉 0', list.filter((x) => x.clientId === 'c1').map((x) => x.kind).join() === 'met', list.map((x) => x.kind))
  check('ML1i 사흘 뒤까지만', !!met(r, '2027-03-06') && !met(r, '2027-03-07'), [met(r, '2027-03-06')?.title, met(r, '2027-03-07')?.title])
  check('ML1j 어제 · 그제의 말', /어제 시간 내어/.test(met(r, '2027-03-04')?.text ?? '') && /3월 3일\(수\)에 시간 내어/.test(met(r, '2027-03-05')?.text ?? ''), met(r, '2027-03-05')?.text)
  const sent = withNoticeSent(r, n!, T, at(T))
  check('ML1k 보낸 뒤에는 안 뜬다 · 되돌리면 다시', !met(sent.record, T) && !!met(sent.undo(sent.record), T))
  check('ML1l 보낸 기록은 저장해도 남는다', normalizeClientOps(JSON.parse(JSON.stringify(sent.record))).notices?.['met:2027-03-03'] === T)
}
/* ML2 — 통화는 남길 것이 있을 때만 */
{
  const bare = did(rec(), '3/3', '첫 통화', T)
  check('ML2a 말만 나눈 통화에는 내지 않는다', !met(bare, T), met(bare, T)?.title)
  const next = did(rec({ nextAction: '방문 · 오전 10시', nextActionDueDate: '2027-03-09' }), '3/3', '첫 통화', T)
  const t = met(next, T)?.text ?? ''
  check('ML2b 통화에서 날을 잡았으면 그 날을 적는다', t.includes('오늘 통화로 말씀 나눠 주셔서 감사합니다.') && /3월 9일\(화\) 오전 10시 · 방문/.test(t), t)
  const again = did(rec({ nextAction: '전화 상담 · 오후 3시', nextActionDueDate: '2027-03-05' }), '3/3', '전화 상담', T)
  check('ML2c 다음도 통화면 [다음 통화]', /\[다음 통화\]\n3월 5일\(금\) 오후 3시(?! ·)/.test(met(again, T)?.text ?? ''), met(again, T)?.text)
}
/* ML3 — 내지 않는 곳 */
{
  for (const name of ['세무사 미팅', '신보 방문', '우리 팀 회의', '견적서 보내기', '제안서 준비', '서류 독촉 전화하기']) check(`ML3a ${name} 에는 내지 않는다`, !met(did(rec({ nextAction: '2차 미팅', nextActionDueDate: '2027-03-11' }), '3/3', name, T), T), name)
  const r = did(rec(), '3/3', '1차 미팅', T)
  check('ML3b 만나기만 했어도 감사 인사는 나온다', /감사합니다/.test(met(r, T)?.text ?? '') && !/\[/.test(met(r, T)?.text ?? ''), met(r, T)?.text)
  for (const stage of ['hold', 'lost']) check(`ML3c ${stage} 로 옮긴 곳에는 0`, !met({ ...r, sales: { interests: [], history: [], ...(r.sales ?? {}), stage } } as never, T), stage)
  check('ML3d 보관한 업체 0', !met({ ...r, archivedAt: at(T) } as never, T))
  check('ML3e 옮김 · 취소 · 못 만남은 만난 것이 아니다', !lastMet(withActivity(rec(), 'profile', '약속 취소 · 3/3 1차 미팅', null, at(T)), T))
  const asked = withActivity(r, 'notice', '서류 요청 보냄 — 재무제표', null, at(T))
  check('ML3f 그날 서류 요청 글을 이미 보냈으면 0', !met(asked, T))
  const inside = did(rec({ nextAction: '제안서 작성해서 보내기', nextActionDueDate: '2027-03-08' }), '3/3', '1차 미팅', T)
  check('ML3g 내가 할 일은 다음에 뵐 날이 아니다', !/제안서|\[다음/.test(met(inside, T)?.text ?? ''), met(inside, T)?.text)
  const bank = did(rec({ nextAction: '신보 방문 · 오후 2시', nextActionDueDate: '2027-03-08' }), '3/3', '1차 미팅', T)
  check('ML3h 다른 곳에 가는 일도 아니다', !/신보|\[다음/.test(met(bank, T)?.text ?? ''), met(bank, T)?.text)
  const gone = did(rec({ nextAction: '2차 미팅', nextActionDueDate: '2027-03-01' }), '3/3', '1차 미팅', T)
  check('ML3i 지난 날은 적지 않는다', !/\[다음/.test(met(gone, T)?.text ?? ''), met(gone, T)?.text)
}
/* ML4 — 같은 날 두 통이 나가지 않게 */
{
  // 내일 약속
  const tomorrow = did(rec({ nextAction: '2차 미팅 · 오전 11시', nextActionDueDate: '2027-03-04' }), '3/3', '1차 미팅', T)
  const a = outboundNotices([tomorrow], T, '')
  check('ML4a 내일 약속은 이 글이 말한다 — 약속 안내 따로 0', a.map((x) => x.kind).join() === 'met', a.map((x) => x.kind))
  const s = withNoticeSent(tomorrow, a[0], T, at(T))
  check('ML4b 보내면 내일 약속 안내도 보낸 것', outboundNotices([s.record], T, '').length === 0 && outboundNotices([s.record], '2027-03-04', '').every((x) => x.kind !== 'meet'), outboundNotices([s.record], '2027-03-04', '').map((x) => x.title))
  check('ML4c 되돌리면 둘 다 다시', outboundNotices([s.undo(s.record)], T, '').map((x) => x.kind).join() === 'met')
  // 전에 부탁한 서류
  let old = rec()
  const req = newDocRequest(old, { id: 'old', title: '정책자금 서류', text: '1. 재무제표\n2. 부가세 과세표준증명', today: '2027-02-20', nowIso: at('2027-02-20') } as never)
  old = did(withDocRequest(old, req!), '3/3', '중간 점검 방문', T)
  const b = outboundNotices([old], T, '')
  check('ML4d 전에 부탁한 서류도 이 글 한 통에', b.map((x) => x.kind).join() === 'met' && /\[앞서 부탁드린 서류\]\n1\. 재무제표/.test(b[0].text), b.map((x) => [x.kind, x.text]))
  const sb = withNoticeSent(old, b[0], T, at(T)).record
  check('ML4e 보내면 그 요청은 다시 부탁한 날이 오늘', (sb.docRequests ?? []).find((q) => q.id === 'old')?.resentAt === T)
  check('ML4f 사흘 안에는 재촉 0 · 그 뒤에는 다시', outboundNotices([sb], '2027-03-05', '').every((x) => x.kind !== 'docs') && outboundNotices([sb], '2027-03-15', '').some((x) => x.kind === 'docs'), outboundNotices([sb], '2027-03-15', '').map((x) => x.title))
  // 그날 말씀하신 서류 — 글을 안 보내도 사흘은 이 글이, 그 뒤에는 재촉이
  let p = did(rec(), '3/3', '1차 미팅', T)
  p = withPromisedDocs(p, [doc('재무제표')], { id: 'q1', from: '1차 미팅', met: T, at: at(T) })
  check('ML4g 사흘째에도 한 통', outboundNotices([p], '2027-03-06', '').map((x) => x.kind).join() === 'met', outboundNotices([p], '2027-03-06', '').map((x) => x.kind))
  check('ML4h 안 보냈으면 나흘째부터 재촉이', outboundNotices([p], '2027-03-07', '').map((x) => x.kind).join() === 'docs', outboundNotices([p], '2027-03-07', '').map((x) => x.kind))
  // 만나고 온 날 여러 통이 한꺼번에 가지 않게
  const many = did(rec({ status: 'active', hirePlans: [{ id: 'hp1', kind: 'youth', count: 2, when: '', status: 'planned', saidAt: '2027-03-03' }], services: { venture: { status: 'done', dueDate: '', nextStep: '', note: '', startedAt: at('2027-02-01'), completedAt: at('2027-03-01'), waitingSince: null, updatedAt: at('2027-03-01') } } }), '3/3', '중간 점검 방문', T)
  const now = outboundNotices([many], T, '')
  check('ML4j 만나고 온 날은 이 글 하나 — 완료 안내 · 채용 안내는 며칠 뒤에', now.map((x) => x.kind).join() === 'met', now.map((x) => x.title))
  const after = withNoticeSent(many, now[0], T, at(T)).record
  check('ML4k 사흘 뒤에는 다시 나온다', outboundNotices([after], '2027-03-05', '').length === 0 && outboundNotices([after], '2027-03-06', '').some((x) => x.kind === 'done' || x.kind === 'hire'), outboundNotices([after], '2027-03-06', '').map((x) => x.title))
  setWaitingUploads(new Map([['c1', 1]]))
  check('ML4i 이미 올리셨으면 또 보내 달라고 하지 않는다', !/서류/.test(met(p, T)?.text ?? ''), met(p, T)?.text)
  setWaitingUploads(new Map())
}
/* ML5 — 해가 바뀐 뒤 · 여러 번 만남 */
{
  const r = did(rec(), '12/30', '1차 미팅', '2027-01-02')
  check('ML5a 지난해 만남을 해 바뀐 뒤 적어도 그날로', lastMet(r, '2027-01-02')?.on === '2026-12-30' && !!met(r, '2027-01-02'), lastMet(r, '2027-01-02'))
  const two = did(did(rec(), '3/3', '전화 상담', T), '3/3', '1차 미팅', T)
  check('ML5b 같은 날 통화도 하고 만났으면 만남으로', lastMet(two, T)?.call === false)
  const noted = withMeetingNote(rec(), { round: 1, text: '첫 미팅', analysis: { reaction: '', issues: [], hesitant: false, nextDocs: [] } } as never, at(T))
  check('ML5c 미팅 기록으로 남긴 만남도', lastMet(noted, T)?.on === T && !!met(noted, T), lastMet(noted, T))
}
/* ML6 — 말로 */
{
  const r = did(rec(), '3/3', '1차 미팅', T)
  for (const say of ['새봄푸드 만난 뒤 보낼 글 줘', '새봄푸드 미팅 후 문자 보여 줘', '새봄푸드 방문 다음 보낼 카톡 줘']) {
    const q = clientAsk(say, [r]) as { kind?: string; kinds?: string[] } | null
    check(`ML6 ${say}`, q?.kind === 'text' && !!q.kinds?.includes('met'), q)
    if (q?.kind === 'text') {
      const res = clientTextResult(q as never, r, outboundNotices([r], T, ''), NOTICE_KIND_WORD, T)
      check(`ML6 글 한 장 — ${say}`, JSON.stringify(res).includes('시간 내어 말씀 나눠 주셔서'), res?.title)
    }
  }
}
console.log(`\ntest:metletter — ${pass} pass · ${fail} fail`)
if (fail) process.exit(1)
