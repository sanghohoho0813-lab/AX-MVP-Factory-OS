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
const { withNextAction } = await import('../clientOpsNextAction')
const { withDatedPromises, withPromisedDocs } = await import('../promisedDocs')
const { withScenarioAnswer } = await import('../scenarioAnswers')
const { newDocRequest, withDocRequest } = await import('../docRequests')
const { metNotice, outboundNotices, withNoticeSent, NOTICE_KIND_WORD } = await import('../outbound')
const { docSay, lastMet, metSure, metToTell } = await import('../metLetter')
const { withApptResult } = await import('../apptResult')
const { sentTick } = await import('../command/tickCommand')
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
/** 그 통화 · 그 자리에서 다음 약속을 정했다(화면이 남기는 줄 그대로) */
const set = (r: ClientOpsRecord, text: string, date: string, day: string) => withNextAction(r, text, date, { at: at(day) })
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
  check('ML1e 들은 말은 싣지 않는다(접은 계획을 적어 두었다고 하지 않게)', !/채용|계획|가지급금/.test(t), t)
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
  const next = set(did(rec(), '3/3', '첫 통화', T), '방문 · 오전 10시', '2027-03-09', T)
  const t = met(next, T)?.text ?? ''
  check('ML2b 통화에서 날을 잡았으면 그 날을 적는다', t.includes('오늘 통화로 말씀 나눠 주셔서 감사합니다.') && /3월 9일\(화\) 오전 10시 · 방문/.test(t), t)
  const again = set(did(rec(), '3/3', '전화 상담', T), '전화 상담 · 오후 3시', '2027-03-05', T)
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
/* ML9 — 독립 검토에서 나온 것 */
{
  const soon = { nextAction: '2차 미팅 · 오후 2시', nextActionDueDate: '2027-03-11' }
  const quiet = (name: string) => met(set(did(rec(), '3/3', name, T), soon.nextAction, soon.nextActionDueDate, T), T)
  for (const name of ['신용보증기금 방문', '기술보증기금 실사', '노동부 방문', '국세청 방문', '등기소 방문', '농협 방문', '새마을금고 방문', '신협 상담', '노무법인 미팅', '법무법인 미팅', '특허법인 방문', '특허사무소 미팅', '보험사 미팅', '증권사 미팅', '투자사 미팅', '지점장 미팅', '주간 회의', '이사 회의', '직원 교육 방문', '가족 만남', '병원 방문', '조문 방문', '세무사 미팅', '다시 전화', '미수금 전화', '보험사 전화'])
    check(`ML9a 이 고객과 만난 것이라고 볼 수 없으면 내지 않는다(${name})`, quiet(name) === null, quiet(name)?.text)
  for (const name of ['1차 미팅', '중간 점검 방문', '정책자금 상담', '공장 방문', '새봄푸드 방문', '박은영 대표님 미팅', '대표님 모시고 신보 방문', '2차 미팅 14:00', '결과 보고 미팅', '재계약 미팅', '전화 상담', '통화'])
    check(`ML9b 아는 말로 된 약속은 그대로(${name})`, quiet(name) !== null)
  const ahead = (name: string) => met(did(rec({ nextAction: name, nextActionDueDate: '2027-03-11' }), '3/3', '1차 미팅', T), T)?.text ?? ''
  for (const name of ['특허사무소 미팅', '노동부 방문', '농협 방문', '주간 회의', '미수금 전화', '입금 확인 전화', '서류 독촉 전화하기', '경리 직원 통화', '김영업 이사 통화', '다시 전화', '이탈 방지 방문', '계약 해지 미팅', '보험 가입 권유 방문', '가격 흥정 미팅'])
    check(`ML9c 다음 약속으로 말하지 않는다(${name})`, !/다음에 뵐 날|다음 통화|3월 11일/.test(ahead(name)), ahead(name))
  check('ML9d 재계약 미팅이 재미팅이 되지 않는다', /3월 11일\(목\) · 재계약 미팅/.test(ahead('재계약 미팅')) && /· 미팅/.test(ahead('제안 미팅')) && !/제안/.test(ahead('제안 미팅')), [ahead('재계약 미팅'), ahead('제안 미팅')])
  check('ML9e 시각을 아직 안 정한 것은 날만', /3월 11일\(목\) · 방문\n/.test(ahead('방문 · 시간 확인 중')), ahead('방문 · 시간 확인 중'))
  check('ML9f 통화 약속은 그대로', /\[다음 통화\]\n3월 11일\(목\) 오후 3시/.test(ahead('전화 상담 · 오후 3시')), ahead('전화 상담 · 오후 3시'))
  // 전화로 한 상담은 만남이 아니다 · 미팅 기록이 있어도
  const sales = (on: string) => ({ stage: 'm1done', meetings: [{ id: 'm1', round: 1, at: at(on), text: '' }], history: [], interests: [], source: '', referrer: '', concern: '', movedAt: at(T) })
  const phone = did(rec({ sales: sales(T) }), '3/3', '1차 전화 상담', T)
  check('ML9g 전화 상담은 통화로', lastMet(phone, T)?.call === true, lastMet(phone, T))
  // 결과 창에서 닫고 다음 날 미팅 준비에 메모만 — 같은 만남
  const memo = did(rec({ sales: sales('2027-03-04') }), '3/3', '1차 미팅', T)
  check('ML9h 다음 날 메모만 적은 것은 새 만남이 아니다', lastMet(memo, '2027-03-04')?.on === T, lastMet(memo, '2027-03-04'))

  // 전에 부탁한 서류의 날을 그 자리에서 말씀하시면
  const item = (label: string) => ({ label, where: '' })
  let asked = did(rec({ docRequests: [{ id: 'q9', sentAt: '2027-02-20', sentAtIso: at('2027-02-20'), title: '첫 서류', items: [item('재무제표'), item('주주명부')] }] }), '3/3', '1차 미팅', T)
  asked = withDatedPromises(asked, [doc('재무제표', '2027-03-10')], at(T), () => 'q10')
  const both = met(asked, T)?.text ?? ''
  check('ML9i 이미 부탁한 서류도 언제까지인지 적힌다', /\[보내 주시기로 하신 서류\]\n1\. 재무제표 \(3월 10일\(수\)까지\)/.test(both) && /\[앞서 부탁드린 서류\]\n1\. 주주명부/.test(both), both)

  // 받은 서류가 있는 날 — 한 통
  const in3 = rec({ docRequests: [{ id: 'q11', sentAt: '2027-02-20', sentAtIso: at('2027-02-20'), title: '첫 서류', items: [{ ...item('재무제표'), doneAt: T }, item('주주명부')] }] })
  const gotDay = did(in3, '3/3', '1차 미팅', T)
  const day = outboundNotices([gotDay], T, '')
  check('ML9j 받은 서류 · 남은 서류 · 감사 인사를 한 통에', day.map((x) => x.kind).join() === 'met' && /보내 주신 서류 잘 받았습니다/.test(day[0].text) && (day[0].text.match(/주주명부/g) ?? []).length === 1, day.map((x) => [x.kind, x.text]))
  const sentDay = withNoticeSent(gotDay, day[0], T, at(T))
  check('ML9j2 끝인사가 두 번 나오지 않는다', (day[0].text.match(/감사합니다\./g) ?? []).length === 2, day[0].text)
  check('ML9k 보내면 둘 다 끝 · 되돌리면 그대로', outboundNotices([sentDay.record], T, '').length === 0 && outboundNotices([sentDay.undo(sentDay.record)], T, '').map((x) => x.kind).join() === 'met', outboundNotices([sentDay.record], T, '').map((x) => x.title))

  // 계약한 날 — 첫 안내와 내일 약속 안내는 그대로 · 만난 뒤 글은 첫 안내에 맡긴다
  const signed = did(rec({ status: 'active', nextAction: '착수 미팅 · 오전 10시', nextActionDueDate: '2027-03-04', contract: { amount: 3000000, signedAt: T, start: { id: 'start-1', on: T, works: ['venture'], fees: ['f1'] } }, fees: [{ id: 'f1', label: '계약금', amount: 1000000, dueDate: '2027-03-10', receivedAt: null, note: '' }], services: { venture: { status: 'in_progress', dueDate: '', nextStep: '', note: '', startedAt: at(T), completedAt: null, waitingSince: null, updatedAt: at(T) } } }), '3/3', '계약 미팅', T)
  const startDay = outboundNotices([signed], T, '').map((x) => x.kind)
  check('ML9k2 계약한 날 내일 약속 안내가 사라지지 않는다', startDay.includes('start') && startDay.includes('meet') && !startDay.includes('met') && met(signed, T) === null, startDay)

  // 아침에 보낸 요청은 저녁 만남을 막지 않는다
  const morning = withActivity(rec(soon), 'notice', '서류 요청 보냄 — 사업자등록증', null, `${T}T00:30:00.000Z`)
  check('ML9l 만나기 전에 보낸 서류 요청은 상관없다', met(did(morning, '3/3', '1차 미팅', T), T) !== null)
  check('ML9m 만난 뒤에 보낸 요청이면 또 내지 않는다', met(withActivity(did(rec(soon), '3/3', '1차 미팅', T), 'notice', '서류 요청 보냄 — 사업자등록증', null, `${T}T08:30:00.000Z`), T) === null)

  // 서류가 많으면
  const many = withPromisedDocs(did(rec(), '3/3', '1차 미팅', T), Array.from({ length: 10 }, (_, i) => doc(`서류${'가나다라마바사아자차'[i]} 증명서`)), { id: 'q12', from: '아주 긴 약속 이름이라서 예순 글자를 훌쩍 넘기는 그런 이름의 첫 번째 미팅 그리고 그 뒤의 이야기까지', met: T, at: at(T) })
  check('ML9n 여덟 가지가 넘으면 외 n가지 · 이름이 길어도 서류가 빠지지 않는다', /\n외 2가지/.test(met(many, T)?.text ?? ''), met(many, T)?.text)
  check('ML9o 서류 이름의 메모는 빼고', docSay('재무제표 (적자라 보여주기 싫어하심)') === '재무제표' && docSay('통장 사본(법인)') === '통장 사본(법인)', docSay('재무제표 (적자라 보여주기 싫어하심)'))
  const at9 = did(rec({ nextAction: '2차 미팅 · 오후 2시', nextActionDueDate: '2027-03-11', apptGo: { date: '2027-03-11', place: '강남역 스타벅스(사모님 모르게)' } }), '3/3', '1차 미팅', T)
  check('ML9p 장소에 붙인 메모는 안 나간다', /장소: 강남역 스타벅스\n/.test(met(at9, T)?.text ?? ''), met(at9, T)?.text)

  const named = [{ id: 'c1', companyName: '새봄푸드', representativeName: '박은영', contactName: '' }]
  const kinds = (said: string) => JSON.stringify((clientAsk(said, named) as { kinds?: string[] } | null)?.kinds)
  check('ML9q 말로 — 만난 뒤 글 줘 · 미팅 후 문자는 약속 안내가 아니다', kinds('새봄푸드 만난 뒤 글 줘') === '["met"]' && kinds('새봄푸드 미팅 후 문자 보여 줘') === '["met"]', [kinds('새봄푸드 만난 뒤 글 줘'), kinds('새봄푸드 미팅 후 문자 보여 줘')])
  check('ML9r 말로 — 만난 뒤 글 보냈어', JSON.stringify(sentTick('새봄푸드 만난 뒤 글 보냈어', named)?.kinds) === '["met"]', sentTick('새봄푸드 만난 뒤 글 보냈어', named))
}

/* ML10 — 두 번째 독립 검토에서 나온 것 */
{
  const sales = (stage: string, over: object = {}) => ({ stage, meetings: [], history: [], interests: [], source: '', referrer: '', concern: '', movedAt: at('2027-02-20'), ...over })
  const close = (r: ClientOpsRecord, name: string, day: string, memo = '') =>
    withApptResult({ ...r, nextAction: name, nextActionDueDate: day }, { outcome: 'done', memo, doneOn: day, next: null, heard: true, move: false, docs: true }, { today: day, at: at(day) }).next
  const pre = (stage = 'm1sched') => rec({ status: 'waiting', sales: sales(stage) })
  // A1 계약 전 고객은 미팅 기록으로 남는다 — 그래도 이름을 본다
  for (const name of ['세무사 미팅', '신용보증기금 방문', '농협 방문', '노무법인 미팅', '건물주 미팅', '가족 만남', '조문 방문', '주간 회의'])
    check(`ML10a 계약 전 고객의 '${name}' 에도 내지 않는다`, met(close(pre(), name, T), T) === null, met(close(pre(), name, T), T)?.text)
  for (const name of ['2차 신보 방문', '2차 세무사 미팅'])
    check(`ML10b 차수가 있어도 다른 분이면 내지 않는다(${name})`, met(close(pre('m1done'), name, T), T) === null, met(close(pre('m1done'), name, T), T)?.text)
  check('ML10c 계약 전 고객의 1차 미팅은 그대로', /오늘 시간 내어 말씀 나눠 주셔서/.test(met(close(pre(), '1차 미팅', T), T)?.text ?? ''))
  check('ML10d 전화 상담이면 통화로', (() => { const r = set(close(pre(), '전화 상담', T), '2차 미팅', '2027-03-11', T); return /오늘 통화로 말씀/.test(met(r, T)?.text ?? '') })())
  // A2
  for (const name of ['소개받은 대표님과 미팅', '다른 대표님과 미팅', '옆 회사 대표님과 미팅', '태양산업 대표님과 미팅', '하나은행 대표님과 미팅', '대표님과 통화 후 세무사 미팅', '대표님을 소개한 지점장 미팅', '본사 회의', '회사 회의', '결산 회의'])
    check(`ML10e 우리 대표님인지 모르면 내지 않는다(${name})`, met(did(rec(), '3/3', name, T), T) === null, met(did(rec(), '3/3', name, T), T)?.text)
  for (const name of ['대표님과 신보 방문', '대표이사 미팅', '박 대표님 미팅', '월간 미팅', '분기 점검 방문', '3월 정기 방문', '계약서 미팅', '줌 미팅', '점심 미팅', '세무 상담', '채용 상담', '새봄 방문', '공장에서 미팅', '평택 공장 방문'])
    check(`ML10f 평범한 고객 약속은 빠지지 않는다(${name})`, met(did(rec({ businessAddress: '경기도 평택시 산단로 12' }), '3/3', name, T), T) !== null)
  check('ML10g 모르는 이름이면 결과 창이 묻고, 켜면 그때는 나온다', !metSure('부장님 미팅', rec()) && metSure('1차 미팅', rec()) && metNotice(did(rec(), '3/3', '부장님 미팅', T), T, '나') === null && metNotice(did(rec(), '3/3', '부장님 미팅', T), T, '나', true) !== null)
  // A4
  const ahead = (name: string) => met(did(rec({ nextAction: `${name} · 오후 2시`, nextActionDueDate: '2027-03-11' }), '3/3', '1차 미팅', T), T)?.text ?? ''
  for (const [name, say] of [['2차 미팅 (사모님이 결정권자)', '2차 미팅'], ['2차 미팅 (예산 없음)', '2차 미팅'], ['중간 점검 방문(잔소리 심함)', '중간 점검 방문'], ['클로징 2차 미팅', '2차 미팅'], ['제안 겸 클로징 미팅', '미팅'], ['박은영 대표 미팅', '미팅'], ['사후관리 미팅', '미팅'], ['가업승계 상담', '미팅'], ['대표님 가지급금 미팅', '미팅']])
    check(`ML10h 다음에 뵐 날에는 자리 이름만(${name})`, new RegExp(`오후 2시 · ${say}\\n`).test(ahead(name)), ahead(name))
  for (const [name, say] of [['재무제표 (매출 줄었다고 함)', '재무제표'], ['통장 사본 (잔액 부족)', '통장 사본'], ['사업자등록증 (경리한테 받기)', '사업자등록증'], ['재무제표(최근 3년)', '재무제표(최근 3년)']])
    check(`ML10i 서류 이름의 메모(${name})`, docSay(name) === say, docSay(name))
  // A5 계약한 날 첫 안내를 드린 뒤
  const signed = { ...did(rec({ status: 'active', nextAction: '착수 미팅', nextActionDueDate: '2027-03-04' }), '3/3', '계약 미팅', T), notices: { 'start:start-1': T } } as ClientOpsRecord
  check('ML10j 계약 첫 안내를 드렸으면 같은 날 만난 뒤 글이 새로 생기지 않는다', met(signed, T) === null, met(signed, T)?.title)
  // A6 만남 글을 미뤘는데 다음 날 통화
  let later = did(rec(), '3/3', '중간 점검 방문', T)
  later = withPromisedDocs(later, [doc('재무제표', '2027-03-10')], { id: 'q20', from: '중간 점검 방문', met: T, at: at(T) })
  later = did(later, '3/4', '전화 상담', '2027-03-04')
  const kept = met(later, '2027-03-04')
  check('ML10k 통화 한 번에 만남 글이 사라지지 않는다', kept?.key === 'c1|met:2027-03-03' && /어제 시간 내어/.test(kept.text) && /재무제표 \(3월 10일/.test(kept.text), kept?.text)
  check('ML10l 만남 글을 드린 뒤에는 통화 글을 또 내지 않는다(새로 말씀하신 서류가 없으면)', met({ ...later, nextAction: '2차 미팅', nextActionDueDate: '2027-03-11', notices: { 'met:2027-03-03': '2027-03-04' } } as ClientOpsRecord, '2027-03-04') === null)
  // A7 이틀 안의 진짜 두 번째 만남
  const second = rec({ sales: sales('m1done', { meetings: [{ id: 'm1', round: 1, at: at(T), text: '' }] }) })
  const two = did(second, '3/2', '첫 통화', '2027-03-02')
  check('ML10m 어제 통화하고 오늘 만난 것은 오늘의 만남', metToTell(two, T)?.on === T && metToTell(two, T)?.call === false, metToTell(two, T))
  const visit = { ...did(rec({ sales: sales('m1done', { meetings: [{ id: 'm2', round: 2, at: at('2027-03-05'), text: '' }] }) }), '3/3', '현장 방문', T), notices: { 'met:2027-03-03': T } } as ClientOpsRecord
  check('ML10n 이틀 뒤 2차 미팅은 새 만남', metToTell(visit, '2027-03-05')?.on === '2027-03-05', metToTell(visit, '2027-03-05'))
}

/* ML11 — 세 번째 독립 검토에서 나온 것 */
{
  const gives = (name: string, r = rec()) => met(did(r, '3/3', name, T), T) !== null
  const OTHER = (
    '세무 사무실 방문|노무 사무실 방문|특허 사무실 방문|법무 사무실 미팅|회계 사무실 미팅|보험회사 미팅|마케팅 회사 미팅|홈페이지 회사 미팅|AI 회사 미팅|스마트공장 회사 미팅|컨설팅 회사 미팅|인증 회사 미팅|진단 회사 방문|' +
    '신규 기업 대표님 미팅|신규 회사 방문|도입 기업 방문|벤처 기업 방문|벤처기업 방문|추가 기업 미팅|협약 기업 미팅|채용 면담|직원 채용 면담|채용 미팅|육아휴직 면담|급여 면담|퇴직금 면담|근로계약 미팅|줌 회의|영상 회의|화상 회의|' +
    '과제 발표 미팅|사업 발표 미팅|지원사업 PT 미팅|주주총회 방문|업무협약 체결 미팅|업무 협약 미팅|세무 미팅|노무 미팅|특허 미팅|보험 미팅|홈페이지 미팅|마케팅 미팅|AI 미팅|스마트공장 점검 미팅|평택 세무 사무실 방문|평택 기업 방문|신축 기업 미팅'
  ).split('|')
  const leaks = OTHER.filter((n) => gives(n, rec({ businessAddress: '경기도 평택시 산단로 12' })))
  check(`ML11a 다른 분과의 약속 ${OTHER.length}가지에는 저절로 내지 않는다`, leaks.length === 0, leaks)
  const short = ([['신한테크', '신한 방문'], ['하나정공', '하나 미팅'], ['국민푸드', '국민 방문'], ['우리산업', '우리 회의'], ['기업과사람', '기업 대표님 추천 미팅'], ['대전정밀', '대전 세무 사무실 방문']] as const).filter(([c, n]) => gives(n, rec({ companyName: c })))
  check('ML11b 상호 앞 두 글자가 은행 · 흔한 말이면 그 회사로 보지 않는다', short.length === 0, short)
  const OURS = (
    '사업장 방문|사업장 점검 방문|사업장 미팅|마무리 미팅|저희 사무실 미팅|우리 사무실 미팅|대표님이 사무실로 방문|대표님 사무실 방문|대표님 회사 방문|본사 방문|공장 방문|제2공장 방문|제2 공장 방문|평택 공장 방문|평택 사무실 방문|새봄푸드 사무실 방문|정기 회사 방문|회사 방문|현장 미팅|' +
    '1차 회의|대표님과 줌 회의|새봄 회의|2차 화상 회의|대표님 채용 면담|대표님 세무 미팅|대표님 홈페이지 미팅|채용 상담|세무 상담|보험 상담|벤처기업 인증 미팅|벤처 인증 미팅|정책자금 미팅|제안 미팅|제안서 설명 미팅|계약 미팅|결산 미팅|재무제표 설명 미팅|정기 미팅|3월 정기 방문|점심 미팅|오후 3시 사업장 방문'
  ).split('|')
  const lost = OURS.filter((n) => !gives(n, rec({ businessAddress: '경기도 평택시 산단로 12' })))
  check(`ML11c 이 고객과의 약속 ${OURS.length}가지는 그대로`, lost.length === 0, lost)
  const ahead = (name: string) => met(did(rec({ nextAction: `${name} · 오후 2시`, nextActionDueDate: '2027-03-11' }), '3/3', '1차 미팅', T), T)?.text ?? ''
  const shown = ['벤처인증 미팅', '대출 미팅', '세무 미팅', '과제 협약 미팅', '채용 면담', '신한 방문'].filter((n) => /다음에 뵐 날/.test(ahead(n)))
  check('ML11d 일 이름만 적힌 다음 약속은 뵐 날로 적지 않는다', shown.length === 0, shown)
  const hidden = ['2차 미팅', '대표님 벤처인증 미팅', '정책자금 상담', '제안 미팅', '사업장 방문'].filter((n) => !/다음에 뵐 날/.test(ahead(n)))
  check('ML11e 또렷한 다음 약속은 그대로 적는다', hidden.length === 0, hidden)

  // 아침에 통화 · 오후에 만남
  const call = withApptResult(rec({ nextAction: '첫 통화', nextActionDueDate: T }), { outcome: 'done', memo: '', next: { text: '방문 · 오후 3시', date: T }, heard: true, move: false }, { today: T, at: `${T}T00:30:00.000Z` }).next
  const first = met(call, T)
  check('ML11f 통화에서 정한 날이 있으면 통화 뒤 글', first?.key === 'c1|met:2027-03-03@call' && /통화로 말씀/.test(first.text), first?.key)
  const sentCall = { ...call, notices: { 'met:2027-03-03@call': T } } as ClientOpsRecord
  const noon = withApptResult(sentCall, { outcome: 'done', memo: '', next: null, heard: true, move: false }, { today: T, at: `${T}T08:00:00.000Z` }).next
  const second = met(noon, T)
  check('ML11g 아침 통화 글을 드렸어도 오후에 뵌 뒤 글이 나온다', second?.key === 'c1|met:2027-03-03' && /시간 내어/.test(second.text), second?.key)
  check('ML11h 만난 뒤 글을 드렸으면 같은 날 통화 글은 따로 없다', met({ ...noon, notices: { 'met:2027-03-03': T } } as ClientOpsRecord, T) === null)
  check('ML11i 통화 글의 표시도 저장해도 남는다', normalizeClientOps(JSON.parse(JSON.stringify(sentCall))).notices?.['met:2027-03-03@call'] === T)
  // 짧은 통화
  const fax = withApptResult(rec({ nextAction: '2차 미팅', nextActionDueDate: '2027-03-11' }), { outcome: 'done', memo: '팩스 번호 여쭤봄', next: null, heard: true, move: false }, { today: T, at: at(T), call: at(T) }).next
  check('ML11j 새로 정한 것이 없는 통화에는 글을 내지 않는다', met(fax, T) === null, met(fax, T)?.text)
  const moved = withApptResult(rec({ nextAction: '2차 미팅', nextActionDueDate: '2027-03-11' }), { outcome: 'done', memo: '12일로', next: { text: '2차 미팅', date: '2027-03-12' }, heard: true, move: false }, { today: T, at: at(T), call: at(T) }).next
  check('ML11k 통화로 날을 바꿨으면 그 날이 담긴 글', /3월 12일/.test(met(moved, T)?.text ?? ''), met(moved, T)?.text)
}

/* ML12 — 네 번째 독립 검토: 괄호 속 다른 분 · 앞말이 붙은 대표님 · 흔한 낱말로 시작하는 상호 · 시청과의 자리 */
{
  const r = (o: Record<string, unknown> = {}) => normalizeClientOps({ id: 'c1', companyName: '새봄푸드', representativeName: '박은영', contactPhone: '010-1111-2222', businessAddress: '경기도 평택시 산단로 12', status: 'waiting', createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z', ...o }) as ClientOpsRecord
  const day = '2027-03-03'
  const gives = (n: string, x = r()) => metSure(n, x)
  const list = (t: string) => t.split('|').map((x) => x.trim())
  const OTHER = list(`세무대리인 미팅|세무사무소 방문|세무사님 상담|기장 사무소 방문|회계사무소 미팅|세무서 방문|새봄푸드 세무사 미팅|대표님 세무사 미팅|새봄푸드 담당 세무사무소 방문|국민은행 대출 상담|은행 지점 방문|기업은행 평택지점 방문|우리은행 상담|카카오뱅크 미팅|지점장님 면담|대표님 거래 은행 방문|새봄푸드 건 은행 미팅|1차 은행 미팅|신용보증재단 상담|중진공 상담|중진공 현장 실사|소상공인진흥공단 방문|고용센터 상담|평택고용센터 방문|평택시청 방문|근로복지공단 평택지사 방문|노동청 방문|특허청 상담|기업지원센터 미팅|테크노파크 방문|창조경제혁신센터 미팅|상공회의소 방문|무역협회 상담|산업단지공단 방문|평택 산단 관리사무소 방문|법원 방문|우체국 방문|평택시 기업지원과 방문|원청 미팅|납품업체 방문|하청업체 미팅|인테리어 업체 미팅|간판 업체 미팅|디자인 회사 방문|개발사 미팅|외주업체 상담|설비 업체 현장 방문|물류회사 미팅|컨설팅업체 미팅|협력업체 미팅|고객사 방문|경쟁사 매장 방문|부동산 방문|신규 고객 상담|잠재고객 미팅|다른 업체 상담|추천 업체 방문|새 거래처 상담|신규 업체 방문|동생 회사 방문|지인 회사 미팅|아드님 회사 상담|신규 대표님 미팅|신규 대표님 상담|홈페이지 대표님 미팅|마케팅 대표님 미팅|AI 대표님 미팅|컨설팅 대표님 미팅|스마트공장 대표님 미팅|특허 대표님 미팅|보험 대표님 상담|카페 사장님 미팅|공장 사장님 미팅|벤처 대표님 미팅|대표님 소개 업체 미팅|대표님 지인 상담|대표님 아들 회사 방문|대표님 추천 회사 미팅|박은영 대표님 소개 회사 방문|박 대표님 남편 미팅|직원 면담|직원 상담|인사팀 미팅|경리 미팅|공장장 면담|노조 면담|실장님 미팅|근로자 대표 면담|육아휴직자 면담|새봄푸드 공장장 미팅|1차 채용 면담|2차 채용 면담|1차 급여 면담|2차 홈페이지 미팅|1차 홈페이지 회사 미팅|2차 과제 발표 미팅|2차 마케팅 회의|3차 업무 회의|2차 사업 회의|1차 사업 발표 미팅|2차 투자자 미팅|1차 세무 미팅|팀 미팅|팀장 회의|월간 회의|업무 회의|내부 미팅|주간 업무 미팅|사업 회의|실적 회의|마케팅 회의|우리 사무실 회의|정기 회의|컨설턴트 미팅|협업 미팅|스터디 미팅|교육 방문|조찬 모임 미팅|미팅 (인테리어 사장님)|상담 (옆 회사 부장님)|방문 (건물 임대인)|미팅(홈페이지 제작사)|미팅 (보험 설계사)|방문 (다른 고객)|상담(신한 지점장)|회사 방문 (납품처)|경기도 미팅|평택시 방문|평택시 미팅|경기도 협의 미팅|이웃 공장 대표님 미팅|소개해 주신 사장님 상담|식당 사장님 방문|최 대표님 미팅|거래처 대표님 상담|입주사 대표님 미팅|대표님 동생분 미팅|사장님 친구분 상담|미팅 (김 사장님)|상담 (입주사 대표님)|방문 (세무서)|미팅(법무사)|미팅 (투자사)|상담 (보증기금 담당)|2차 세무 미팅|1차 특허 미팅|3차 마케팅 미팅|2차 육아휴직 면담|1차 직원 면담|2차 주주총회 참석|평택시청 미팅|평택시 기업지원 상담|경기도청 방문|경기도 사업 설명 미팅|산단 입주사 방문|상생재단 미팅|로펌 미팅|노무사 상담|대학교 산학협력단 방문|연구원 미팅|전시회 방문|박람회 방문|기자 미팅|유튜브 촬영 미팅|강의 미팅|강연 방문|면접 미팅|직원 1차 면담|신입 면담|부사장님 미팅|총무팀 방문|견적 업체 방문|이사짐 업체 미팅|차량 점검 방문|건강 검진 방문`)
  const OWN = list(`첫 방문|초도 미팅|1차 상담|2차 방문 상담|3차 클로징 미팅|사업장 첫 방문|대표님 면담|대표님 뵙기|박은영 대표님 점심 식사 미팅|박 대표 미팅|새봄푸드 2차 미팅|새봄푸드 공장 방문|새봄푸드 대표님 상담|제안서 설명 방문|견적 설명 미팅|계약 체결 방문|계약서 날인 방문|서류 수령 방문|서류 받으러 방문|자료 전달 방문|정책자금 결과 설명 미팅|고용지원금 안내 미팅|벤처인증 진행 상황 미팅|연구소 설립 상담|특허 상담|가업승계 컨설팅 미팅|월간 보고 미팅|분기 정기 방문|상반기 결산 미팅|연말 인사 방문|명절 인사 방문|새해 인사 방문|재계약 상담|사후관리 방문|중간보고 미팅|최종 보고 미팅|착수 미팅|킥오프 미팅|온라인 미팅|화상 상담|줌으로 미팅|구글미트 미팅|사무실 방문 상담|내방 상담|카페 미팅|스타벅스 평택점 미팅|평택 사업장 방문|현장 점검 방문|신축 공장 방문|제1공장 방문|오후 2시 방문 상담|대표님 식사 미팅|저녁 식사 미팅|점심 식사 겸 미팅|티타임 미팅|육아휴직 상담|퇴직금 상담|직원 채용 상담|세금 상담|경정청구 설명 미팅|지원사업 설명 미팅|지원사업 신청 상담|사업계획서 검토 미팅|진단 결과 설명 미팅|맞춤 진단 미팅|추가 상담|후속 미팅|안부 방문|대표님과 저녁 미팅|2차 미팅 (공장)|계약 미팅 오전 11시|방문 예정|상담 예약|대표님 미팅 (아드님 동석)|대표님·이사님 미팅|ISO 인증 설명 미팅|법인전환 상담|컨설팅 1차 미팅|자문 미팅|정기 자문 방문|대표님 공장에서 미팅|1차 방문|2차 상담|박은영 대표 미팅|대표님 미팅 오후 3시|대표님과 점심 미팅|새봄푸드 방문|새봄푸드 정기 미팅|정기 미팅|월간 미팅|분기 점검 미팅|계약 미팅|계약 설명 방문|정책자금 상담|정책자금 설명 미팅|벤처인증 상담|연구소 상담|결산 설명 미팅|성과 보고 방문|서류 전달 방문|재방문|첫 상담|마무리 미팅|평택 공장 방문|평택시 사업장 방문|공장 방문|회사 방문|현장 방문|화상 미팅|줌 미팅|대표님 미팅 (예산 확인)|2차 미팅 (계약서 지참)|방문 상담 (2층)|대표님 미팅 (세무사 동석)|저녁 미팅|점심 미팅|제안 미팅|제안서 미팅|견적 미팅|재계약 미팅`)
  const leak = OTHER.filter((n) => gives(n))
  check(`ML12a 다른 분과의 자리 ${OTHER.length}가지`, leak.length === 0, leak)
  const miss = OWN.filter((n) => !gives(n))
  check(`ML12b 이 고객과의 자리 ${OWN.length}가지`, miss.length === 0, miss)
  const GENERIC: [string, string][] = [['월간디자인', '월간 회의'], ['온라인마켓', '온라인 회의'], ['영상미디어', '영상 회의'], ['아침식품', '아침 회의'], ['물류마스터', '물류 회사 미팅'], ['광고천재', '광고 회사 미팅'], ['부동산랜드', '부동산 미팅'], ['디자인하우스', '디자인 회사 미팅'], ['인쇄나라', '인쇄 회사 방문'], ['포장이엔지', '포장 업체 방문'], ['건설산업개발', '건설 회사 미팅'], ['유통플러스', '유통 회사 방문'], ['식품명가', '식품 회사 방문'], ['세종세무회계솔루션', '세종 세무 미팅'], ['강남정밀', '강남 미팅'], ['소프트웨어랩', '소프트웨어 회사 미팅'], ['개발자들', '개발 회사 미팅'], ['기술과사람', '기술 미팅'], ['디자인하우스', '디자인 미팅'], ['청년다방', '청년 면담'], ['팀프레시', '팀 미팅'], ['우리소프트', '우리 은행 방문'], ['경리나라', '경리 미팅'], ['노동자협동조합', '노동 상담'], ['변호인단', '변호 상담']]
  const g = GENERIC.filter(([c, n]) => gives(n, r({ companyName: c })))
  check('ML12c 흔한 낱말로 시작하는 상호를 줄여 부른 것으로 보지 않는다', g.length === 0, g)
  check('ML12c2 그런 상호도 이름 전체면 그 회사다', gives('온라인마켓 미팅', r({ companyName: '(주)온라인마켓' })) && gives('한빛 방문', r({ companyName: '(주)한빛정밀' })))
  const next = (n: string) => /다음에 뵐 날/.test(metNotice(withActivity(r({ nextAction: `${n} · 오후 2시`, nextActionDueDate: '2027-03-11' }), 'appt', '약속 · 3/3 1차 미팅 — 했어요', null, `${day}T06:00:00.000Z`), day, '나')?.text ?? '')
  const shown = [...OTHER, ...list(`업무 미팅|기업 미팅|기업 방문|신규 상담|신규 미팅|카페 사장님 미팅|평택 미팅`)].filter(next)
  check('ML12d 다른 분과의 약속은 다음에 뵐 날로 적지 않는다', shown.length === 0, shown)
}

console.log(`\ntest:metletter — ${pass} pass · ${fail} fail`)
if (fail) process.exit(1)
