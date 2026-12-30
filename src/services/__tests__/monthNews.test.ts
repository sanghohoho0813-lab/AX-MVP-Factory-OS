/** D-1021 이번 달 한 일 알리기 — 기록에 있는 것만 · 내부 글은 꺼 둔 채 · 매달 받는 고객만 챙김 · 보내면 한 번 */
import { normalizeClientOps } from '../clientOpsService'
import type { ClientOpsRecord } from '../../types/clientOps'
import type { JournalEntry } from '../../types/bridge'
import { NOW_YM, buildMonthNews, feeMonth, newsKey, newsTold, progressDue, monthNewsDue, monthlyFeesFor, newsMonthDue, newsMonthNow, newsNotice, newsText, withNewsSkipped, withoutNewsSkipped, type NewsLine } from '../monthNews'
import { withMonthly } from '../monthlyFee'
import { outboundNotices, withNoticeSent } from '../outbound'
import { careItemFor, lastTouchOf } from '../clientCare'
import { withDocRequest } from '../docRequests'
import { withSteps, withStepDone, stepsFromText } from '../workSteps'
import { openDoc } from '../openDoc'
import { DOCUMENTS } from '../../content/clientOpsCatalog'
import { buildClientReport, reportKakao } from '../clientReport'
import { withService } from '../clientOpsService'
import { journalTouch } from '../recontact'
import { planCommand } from '../command/router'
import { normalizeSpoken } from '../command/spoken'

let pass = 0
let fail = 0
const check = (name: string, ok: boolean, got?: unknown) => {
  if (ok) pass += 1
  else {
    fail += 1
    console.log('FAIL ', name, got === undefined ? '' : JSON.stringify(got).slice(0, 900))
  }
}
const T = '2026-12-28'
const YM = '2026-12'
const svc = (over: object) => ({ status: 'in_progress', dueDate: '', nextStep: '', note: '', startedAt: null, completedAt: null, waitingSince: null, ...over })
const base = (over: object = {}): ClientOpsRecord => ({ ...normalizeClientOps({ id: 'c1', companyName: '한솔테크(주)', representativeName: '김한솔', status: 'active', contract: { signedAt: '2026-03-02' }, createdAt: '2026-03-02T00:00:00.000Z', updatedAt: '2026-03-02T00:00:00.000Z', ...over }) })
let n = 0
const j = (over: Partial<JournalEntry>): JournalEntry => {
  n += 1
  return { id: `j${n}`, workspaceId: null, ownerId: null, entryDate: '2026-12-10', entryType: 'follow_up', content: '', clientId: 'c1', projectId: null, serviceKey: null, dueDate: '2026-12-10', pinned: false, completed: true, completedAt: '2026-12-10T03:00:00.000Z', createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-10T03:00:00.000Z', ...over }
}
const texts = (lines: readonly NewsLine[], group?: string, on = true) => lines.filter((l) => l.on === on && (!group || l.group === group)).map((l) => l.text)

/* 한 일 — 업무 · 신청 · 입금 */
{
  const r = base({ services: { venture: svc({ status: 'done', completedAt: '2026-12-14T03:00:00.000Z' }), policyFund: svc({ dueDate: '2027-01-20', nextStep: '내부 메모 — 이사회 설득', startedAt: '2026-12-10T03:00:00.000Z' }) } })
  const v = buildMonthNews(r, [], T, YM).lines
  check('끝낸 업무 — 이름 · 끝낸 날', texts(v, 'did').some((t) => /마무리 \(12\/14\)$/.test(t)), v)
  check('하고 있는 업무 — 이번 달에 시작 · 목표일', texts(v, 'doing').some((t) => /시작 \(목표 1\/20\)$/.test(t)), v)
  check("업무에 적어 둔 '다음 할 일' 은 꺼 둔 채", !texts(v).some((t) => /이사회/.test(t)) && texts(v, 'next', false).some((t) => /이사회/.test(t)), v)
  const prev = buildMonthNews(r, [], T, '2026-11').lines
  check('지난달 것으로 보면 이번 달에 끝낸 일은 없다', !texts(prev, 'did').length, prev)
}
{
  const f = (over: object) => ({ id: 'f1', programName: '창업도약패키지', institution: '', status: 'submitted', applyDueDate: '', submittedAt: null, resultAt: null, requestedAmount: null, approvedAmount: null, note: '내부 메모', createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-11-01T00:00:00.000Z', ...over })
  const lines = (over: object) => buildMonthNews(base({ fundingApplications: [f(over)] }), [], T, YM).lines
  check('접수한 신청 — 결과 발표 예정일도', texts(lines({ submittedAt: '2026-12-03', resultDueDate: '2027-01-15' })).join('|') === '창업도약패키지 신청서 접수 (12/3) · 결과 1/15 발표 예정', lines({ submittedAt: '2026-12-03', resultDueDate: '2027-01-15' }))
  check('지난달에 접수한 것은 기다리는 중(한 사업 한 줄)', texts(lines({ submittedAt: '2026-11-03' })).join('|') === '창업도약패키지 심사 결과 기다리는 중')
  check('선정 — 선정 금액이라고 밝힘', texts(lines({ status: 'selected', submittedAt: '2026-12-01', resultAt: '2026-12-20', approvedAmount: 30_000_000 })).join('|') === '창업도약패키지 선정 (12/20) — 선정 금액 3,000만원')
  check('입금 — 한 줄로', texts(lines({ status: 'selected', resultAt: '2026-12-02', approvedAmount: 30_000_000, executedAmount: 28_000_000, executedAt: '2026-12-22' })).join('|') === '창업도약패키지 입금 확인 — 2,800만원 (12/22)')
  const rej = lines({ status: 'rejected', resultAt: '2026-12-20', rejectReasons: ['score'], rejectNote: '재무 점수 낮음' })
  check('떨어진 결과는 꺼 둔 채 · 까닭은 어디에도 없음', !texts(rej).length && texts(rej, 'did', false).length === 1 && !JSON.stringify(rej).includes('재무 점수'), rej)
  check('검토만 하는 공고는 꺼 둔 채', !texts(lines({ status: 'watching', applyDueDate: '2027-01-10' })).length && texts(lines({ status: 'watching', applyDueDate: '2027-01-10' }), 'next', false).length === 1)
}
/* 받은 고용지원금 */
{
  const v = buildMonthNews(base(), [], T, YM, { paid: [{ programName: '청년일자리도약장려금', who: 'e1', date: '2026-12-05', amount: 3_600_000 }, { programName: '청년일자리도약장려금', who: 'e2', date: '2026-11-05', amount: 3_600_000 }], unclear: 1 }).lines
  check('그 달에 받은 고용지원금만 · 이름 없이', texts(v).join('|') === '청년일자리도약장려금 입금 확인 — 360만원 (직원 1명 · 1번 입금)', v)
}
/* 통화 · 만남 · 할 일 */
{
  const log = [
    j({ entryType: 'call', entryDate: '2026-12-03', content: '재무제표 관련 통화 — 대표님이 대출 이자 부담된다고 하심' }),
    j({ entryType: 'call', entryDate: '2026-12-04', content: '부재중 — 안 받으심' }),
    j({ entryType: 'follow_up', content: '오후 3시 한솔테크 통화', completedAt: '2026-12-10T06:00:00.000Z' }),
    j({ entryType: 'follow_up', content: '한솔테크(주) 방문', completedAt: '2026-12-12T06:00:00.000Z' }),
    j({ entryType: 'follow_up', content: '세무사 통화', completedAt: '2026-12-13T06:00:00.000Z' }),
    j({ entryType: 'note', serviceKey: 'appt:done', entryDate: '2026-12-19', content: '중간 점검 미팅 — 했어요\n대표님이 직원 문제로 힘들어하심' }),
    j({ content: '사업계획서 초안 쓰기', completedAt: '2026-12-15T06:00:00.000Z' }),
    j({ content: '한솔테크 잔금 독촉', completedAt: '2026-12-15T06:00:00.000Z' }),
    j({ content: '영업 제안 반응 확인', serviceKey: 'pitch:offer', completedAt: '2026-12-15T06:00:00.000Z' }),
    j({ content: '병원 예약', serviceKey: 'personal', clientId: 'c1', completedAt: '2026-12-15T06:00:00.000Z' }),
    j({ content: '아직 안 한 일', completed: false, completedAt: null }),
    j({ content: '다른 업체 일', clientId: 'c2' }),
    j({ content: '지난달 일', completedAt: '2026-11-15T06:00:00.000Z' }),
    j({ entryType: 'note', content: '대표 성격이 급하다' }),
  ]
  const v = buildMonthNews(base(), log, T, YM).lines
  const on = texts(v, 'did')
  check('통화는 닿은 날만 — 부재중 · 세무사와 한 통화는 아니다', on.includes('통화드린 날 — 12/3 · 12/10'), on)
  check('만난 날 — 끝낸 방문 · 약속 결과', on.includes('만나 뵌 날 — 12/12 · 12/19'), on)
  check('업무 일기 글은 켜진 줄에 하나도 없다', !JSON.stringify(on).match(/대출|직원 문제|성격|초안|독촉|세무사/), on)
  const off = texts(v, 'did', false)
  check('끝낸 할 일은 꺼 둔 채 · 업체 이름 · 시각은 뗀다', off.includes('사업계획서 초안 쓰기 (12/15)') && off.includes('세무사 통화 (12/13)'), off)
  check('돈 · 영업 · 개인 · 다른 업체 · 메모는 후보에도 없다', !JSON.stringify(v).match(/독촉|반응 확인|병원|다른 업체|지난달|성격|아직 안 한|대출|직원 문제/), v)
}
/* 서류 · 부탁 */
{
  const docs = base({ documents: { cretopReport: { received: true, issuedAt: '', fileName: 'c.pdf', fileSize: 1, storagePath: '', note: '', updatedAt: '2026-12-08T00:00:00.000Z', uploadedAt: '2026-12-08T03:00:00.000Z' }, businessRegistration: { received: true, issuedAt: '', fileName: 'a.pdf', fileSize: 1, storagePath: '', note: '', updatedAt: '2026-12-08T00:00:00.000Z', uploadedAt: '2026-12-08T03:00:00.000Z' }, financialStatements: { received: true, issuedAt: '', fileName: 'b.pdf', fileSize: 1, storagePath: '', note: '', updatedAt: '2026-11-08T00:00:00.000Z', uploadedAt: '2026-11-08T03:00:00.000Z' } } })
  check('그 달에 넣은 서류만 · 우리가 보려고 뽑은 신용자료 · 신분증은 빼고', texts(buildMonthNews(docs, [], T, YM).lines, 'did').some((t) => t === '서류 정리 — 사업자등록증'), buildMonthNews(docs, [], T, YM).lines)
  const asked = withDocRequest(base(), { title: '서류 요청 문구', items: [{ label: '재무제표', where: '' }, { label: '통장 사본', where: '' }] } as never, T as never) as unknown as { record?: ClientOpsRecord } & ClientOpsRecord
  const rec = asked.record ?? asked
  const v = buildMonthNews(rec, [], T, YM).lines
  const ask = v.find((l) => l.id === 'ask:docs')
  check('아직 기다리는 서류 — 켜 두고 · 보내면 그 요청의 다시 부탁한 날', !!ask && ask.on && ask.text === '보내 주실 서류 — 재무제표 · 통장 사본' && ask.resend?.length === 1, { v, req: rec.docRequests })
}
/* 다음 약속 · 확인서 */
{
  const v = (text: string, d = '2027-01-07') => texts(buildMonthNews(base({ nextAction: text, nextActionDueDate: d }), [], T, YM).lines, 'next')
  check('다음 약속 — 날짜 · 시각 · 우리끼리 부르는 말은 뺀다', v('클로징 미팅 · 오후 2시').join('|') === '1/7 오후 2시 미팅', v('클로징 미팅 · 오후 2시'))
  check('혼자 할 일은 고객 글에 없다', !v('제안서 보내기').length && !v('세무 자료 정리').length)
  check('다음 달을 넘긴 약속은 넣지 않는다', !v('방문', '2027-02-10').length)
}
/* 독립 검토에서 찾은 것 — 켜 둔 채 나가면 안 되는 것들 */
{
  const appt = (text: string) => buildMonthNews(base({ contactName: '이민수 과장', nextAction: text, nextActionDueDate: '2027-01-07' }), [], T, YM).lines.filter((l) => l.id === 'appt')
  for (const t of ['재계약 제안', '보험 제안', '미수금 상담', '잔금 받으러 방문', '해지 방어 상담', '방문 — 대표님 기분 안 좋으심, 말조심', '3차 미팅(수수료 20% 요구할 것)', '경리 박지영 해고 문제 상담', '대표 미팅 010-1234-5678', '다움에너지 미팅', '신보 방문', '내부 회의', '미팅 취소 여부 확인'])
    check(`다음 약속 — '${t}' 는 켜 둔 채 내밀지 않고 글에 그 말이 없다`, appt(t).every((l) => !l.on && /^1\/7 (?:미팅|방문|상담|회의|만남)$/.test(l.text)), appt(t))
  for (const [t, want] of [['2차 미팅', '1/7 2차 미팅'], ['중간 점검 방문 · 오전 10시', '1/7 오전 10시 중간 점검 방문'], ['한솔테크 방문', '1/7 방문'], ['대표님 미팅', '1/7 대표님 미팅']] as const) check(`다음 약속 — '${t}'`, appt(t)[0]?.on === true && appt(t)[0]?.text === want, appt(t))

  const at = '2026-12-10T03:00:00.000Z'
  const doc = { received: true, issuedAt: '', fileName: 'c.pdf', fileSize: 1, storagePath: '', note: '', updatedAt: at, uploadedAt: at }
  const labels = ['크레탑 기업종합보고서 (2)', '대표 신용점수 조회', '주민등록등본 · 가족관계증명서', '기타 · 확인 필요', '한솔테크 제안서(내부 검토용)', '부가세 과세표준증명원 (2)', '벤처기업확인서', '국세 완납증명서']
  const custom = labels.map((label, i) => ({ id: `d${i}`, key: `customdoc_${i}`, label, validMonths: null, sensitive: false }))
  const r = normalizeClientOps({ ...base(), customDocuments: custom, documents: { ...Object.fromEntries(custom.map((c) => [c.key, doc])), healthInsurance: doc, businessNumber: doc } } as never)
  const v = buildMonthNews(r, [], T, YM).lines
  const on = texts(v, 'did').join('|')
  check('서류 — 고객이 봐도 되는 이름만 켠다', /부가세 과세표준증명원/.test(on) && /벤처기업확인서/.test(on) && /국세 완납증명서/.test(on) && !/크레탑|신용|주민|기타|제안서|\(2\)|건강보험|번호/.test(on), on)
  check('신용자료 · 신분 서류 · 내부 자료는 꺼 둔 줄에도 없다', !/크레탑|신용|주민|제안서/.test(JSON.stringify(v)) && texts(v, 'did', false).some((t) => /기타/.test(t)), v)

  const day = (content: string, over: Partial<JournalEntry> = {}) => buildMonthNews(base(), [j({ content, completedAt: at, ...over })], T, YM).lines
  for (const t of ['신보 방문', '기보 실사', '중진공 상담', '변호사 미팅', '심사역 미팅', '홈페이지 업체 미팅', '다움에너지 미팅', '영업 회의', '소진공 통화', '건물주 통화', '박실장 통화', '주무관 통화'])
    check(`'${t}' 은 이 고객을 뵌 날 · 통화한 날이 아니다`, !texts(day(t)).length, day(t))
  check("약속 결과 '신보 방문 — 했어요' 도", !texts(day('신보 방문 — 했어요', { entryType: 'note', serviceKey: 'appt:done' })).length)
  for (const t of ['중진공 김대리 통화 — 한도 문의', '박실장(소개자) 통화 — 수수료 얘기', '무응답 — 문자 남김', '미응답', '응답 없음', '신호만 가고 끊김', '통화 실패', '통화 못해서 문자 남김', '음성사서함으로 넘어감', '받질 않음', '전화 불통', '자리 비우심 — 비서가 받음'])
    check(`통화 기록 '${t}' 은 통화드린 날이 아니다`, !texts(day(t, { entryType: 'call' })).length, day(t, { entryType: 'call' }))
  for (const t of ['대표님 통화', '김한솔 대표님과 통화', '안부 전화', '재무제표 관련 통화 — 이자 부담', '서류 안내 통화', '직접 만나 이야기하기로']) check(`통화 기록 '${t}' 은 통화드린 날`, texts(day(t, { entryType: 'call' })).join() === '통화드린 날 — 12/10', day(t, { entryType: 'call' }))
  for (const t of ['한솔테크 방문', '대표님 미팅', '정기 점검 방문', '12월 월간 미팅']) check(`'${t}' 은 만나 뵌 날`, texts(day(t)).join() === '만나 뵌 날 — 12/10', day(t))

  const f = (over: object) => buildMonthNews(base({ fundingApplications: [{ id: 'f1', programName: '창업도약패키지', institution: '', status: 'preparing', applyDueDate: '', submittedAt: null, resultAt: null, requestedAmount: null, approvedAmount: null, note: '', createdAt: '2026-10-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z', ...over }] }), [], '2027-01-05', YM).lines
  check('마감이 지난 신청 준비는 꺼 둔 채', !texts(f({ applyDueDate: '2026-10-31' })).length && texts(f({ applyDueDate: '2026-10-31' }), 'doing', false).length === 1, f({ applyDueDate: '2026-10-31' }))
  check('월초에 지난달 것을 볼 때 — 그 뒤 선정돼도 접수한 것은 남는다', texts(f({ status: 'selected', submittedAt: '2026-12-20', resultAt: '2027-01-03' })).join() === '창업도약패키지 신청서 접수 (12/20)')
  check('그 뒤 떨어졌으면 꺼 둔 채 묻는다', !texts(f({ status: 'rejected', submittedAt: '2026-12-20', resultAt: '2027-01-03' })).length && texts(f({ status: 'rejected', submittedAt: '2026-12-20', resultAt: '2027-01-03' }), 'did', false).length === 1)

  const due = withDocRequest(base(), { title: '서류', items: [{ label: '재무제표', where: '' }], dueOn: '2027-01-20' } as never, T as never) as unknown as { record?: ClientOpsRecord } & ClientOpsRecord
  const dr = due.record ?? due
  if (dr.docRequests?.[0]) dr.docRequests[0] = { ...dr.docRequests[0], dueOn: '2027-01-20' }
  const dl = buildMonthNews(dr, [], T, YM).lines.filter((l) => l.group === 'ask')
  check('주시기로 한 날 전 서류 — 언제까지인지만 · 다시 부탁으로 치지 않는다', dl.length === 1 && dl[0].text === '1/20까지 주시기로 하신 서류 — 재무제표' && !dl[0].resend, dl)
  const after = withNoticeSent(dr, newsNotice(dr, dl, YM, 'x', T), T).record
  check('보낸 뒤에도 사흘 만에 독촉이 뜨지 않는다', !outboundNotices([after], '2026-12-31').some((x) => x.kind === 'docs'), outboundNotices([after], '2026-12-31').map((x) => x.title))

  const late = base({ notices: { 'news:2026-12': '2026-12-26' }, services: { venture: svc({ status: 'done', completedAt: '2026-12-30T03:00:00.000Z' }), policyFund: svc({ status: 'done', completedAt: '2026-12-20T03:00:00.000Z' }) } })
  const jan = texts(buildMonthNews(late, [], '2027-01-26', '2027-01').lines, 'did')
  check('지난달 글을 보낸 뒤 끝낸 일은 이번 달 글에(앞서 알린 것은 다시 없음)', jan.length === 1 && /마무리 \(12\/30\)$/.test(jan[0]), jan)

  const fees = (label: string, dueDate: string) => ({ fees: [{ id: 'x1', label, amount: 300_000, dueDate, receivedAt: '', monthly: 'm1' }] }) as never
  check('몇 월분 — 줄 이름의 달이 먼저 · 가까운 해로', feeMonth({ id: 'x', label: '자문료 1월분', dueDate: '2026-12-25' }) === '2027-01' && feeMonth({ id: 'x', label: '12월분 기장료', dueDate: '2027-01-10' }) === '2026-12' && feeMonth({ id: 'x', label: '기장료 12월', dueDate: '2027-01-10' }) === '2026-12' && feeMonth({ id: 'x', label: '기장료', dueDate: '2027-01-10' }) === '2027-01')
  const ft = (label: string, d: string) => buildMonthNews(base(fees(label, d)), [], '2027-01-05', YM).lines.filter((l) => l.group === 'fee').map((l) => l.text)
  check('입금 줄에 달을 두 번 적지 않는다', ft('12월분 기장료', '2027-01-10').join() === '12월분 기장료 30만원 — 1/10까지 부탁드립니다' && ft('기장료 12월분(부가세 별도)', '2027-01-10').join() === '12월분 기장료(부가세 별도) 30만원 — 1/10까지 부탁드립니다', [ft('12월분 기장료', '2027-01-10'), ft('기장료 12월분(부가세 별도)', '2027-01-10')])

  const done = base({ services: { venture: svc({ status: 'done', completedAt: '2026-12-27T03:00:00.000Z' }), policyFund: svc({ status: 'waiting_client', waitingSince: '2026-12-15T03:00:00.000Z' }) } })
  const dv = buildMonthNews(done, [], T, YM).lines.filter((l) => l.on)
  const kinds = (r2: ClientOpsRecord) => outboundNotices([r2], T).map((x) => x.kind)
  check('한 글로 알린 마무리 · 회신 부탁은 같은 날 또 뜨지 않는다', kinds(done).includes('done') && kinds(done).includes('reply') && !kinds(normalizeClientOps(withNoticeSent(done, newsNotice(done, dv, YM, 'x', T), T).record)).some((k) => k === 'done' || k === 'reply'), [kinds(done), kinds(withNoticeSent(done, newsNotice(done, dv, YM, 'x', T), T).record)])
}
/* 입금 줄은 꺼 둔 채 */
{
  const r = withMonthly(base(), { id: 'm1', name: '자문료', amount: 300_000, day: 31, first: '2026-12', count: 12 })
  const v = buildMonthNews(r, [], T, YM).lines
  const fee = v.find((l) => l.group === 'fee')
  check('자문료 줄 — 꺼 둔 채 · 받을 날', !!fee && !fee.on && fee.text === '12월분 자문료 30만원 — 12/31까지 부탁드립니다', fee)
  check('이미 받은 달이면 없다', !buildMonthNews({ ...r, fees: r.fees.map((f, i) => (i === 0 ? { ...f, receivedAt: '2026-12-20' } : f)) }, [], T, YM).lines.some((l) => l.group === 'fee'))
}
/* 글 */
{
  const r = base({ services: { venture: svc({ status: 'done', completedAt: '2026-12-14T03:00:00.000Z' }) } })
  const lines = buildMonthNews(r, [], T, YM).lines
  const t = newsText(r, lines.filter((l) => l.on), YM, '미래컨설팅 이수민')
  check('카톡 글 — 인사 · 묶음 · 끝인사', t.startsWith('안녕하세요, 김한솔 대표님. 미래컨설팅 이수민입니다.\n12월에 한 일을 정리해 드립니다.\n\n[12월에 한 일]\n· ') && t.endsWith('감사합니다.'), t)
  check('켠 줄이 없으면 빈 글', newsText(r, [], YM, '') === '')
  check('아무 기록이 없으면 지어내지 않는다', buildMonthNews(base(), [], T, YM).lines.length === 0)
}
/* 언제 · 누구에게 */
{
  const monthly = (over: object = {}) => withMonthly(base(over), { id: 'm1', name: '자문료', amount: 300_000, day: 25, first: '2026-12', count: 12 })
  check('25일부터 이번 달 · 10일까지 지난달 · 사이는 없음', newsMonthDue('2026-12-25') === '2026-12' && newsMonthDue('2027-01-10') === '2026-12' && newsMonthDue('2026-12-24') === '' && newsMonthDue('2027-01-11') === '')
  check('매달 받는 계약 고객만', monthNewsDue([monthly()], T).clients.length === 1 && monthNewsDue([base()], T).clients.length === 0 && monthNewsDue([monthly({ status: 'waiting' })], T).clients.length === 0 && monthNewsDue([monthly({ status: 'completed' })], T).clients.length === 0 && monthNewsDue([monthly({ archivedAt: '2026-12-01T00:00:00.000Z' })], T).clients.length === 0)
  check('아직 시작 안 한 달은 아니다', monthNewsDue([withMonthly(base(), { id: 'm1', name: '자문료', amount: 300_000, day: 25, first: '2027-01', count: 12 })], T).clients.length === 0)
  const prev = withMonthly(base(), { id: 'm1', name: '기장료', amount: 100_000, day: 10, first: '2027-01', count: 6, prev: true })
  check('지난달 치를 받는 곳 — 1/10 에 받는 돈은 12월 것', monthlyFeesFor(prev, '2026-12').length === 1 && monthlyFeesFor(prev, '2027-06').length === 0 && monthNewsDue([prev], T).clients.length === 1)
  const skipped = withNewsSkipped(monthly(), YM, '2026-12-28T00:00:00.000Z')
  check('넘기면 안 보이고 · 되돌리면 다시 · 다음 달에는 다시', monthNewsDue([skipped], T).clients.length === 0 && monthNewsDue([withoutNewsSkipped(skipped, YM)], T).clients.length === 1 && monthNewsDue([skipped], '2027-01-26').clients.length === 1)
  check('창을 그냥 열면 — 월초에는 지난달 · 이미 보냈으면 이번 달', newsMonthNow(monthly(), '2027-01-05') === '2026-12' && newsMonthNow({ notices: { 'news:2026-12': '2026-12-29' } }, '2027-01-05') === '2027-01' && newsMonthNow(monthly(), '2027-01-12') === '2027-01')
}
/* 보냈어요 */
{
  const r = withMonthly(base({ activity: [], services: { venture: svc({ status: 'done', completedAt: '2026-11-01T03:00:00.000Z' }) } }), { id: 'm1', name: '자문료', amount: 300_000, day: 20, first: '2026-12', count: 12 })
  const lines = buildMonthNews(r, [], T, YM).lines
  const fee = lines.filter((l) => l.group === 'fee')
  const LATER = '2026-12-30'
  const { record: sent, undo } = withNoticeSent(r, newsNotice(r, fee, YM, 'x', T), T)
  check('[보냈어요] — 그 달 한 번 · 저장을 거쳐도 남음', normalizeClientOps(sent).notices?.['news:2026-12'] === T && monthNewsDue([normalizeClientOps(sent)], T).clients.length === 0, sent.notices)
  check('같이 안내한 자문료는 보낼 안내에 또 뜨지 않는다', outboundNotices([{ ...r }], LATER).some((x) => x.kind === 'fee') === true && !outboundNotices([sent], LATER).some((x) => x.kind === 'fee'), outboundNotices([r], LATER).map((x) => x.title))
  check('업체 활동 기록 한 줄', sent.activity[0]?.text === '고객에게 안내 보냄 — 12월 한 일 알리기')
  const back = undo(sent)
  check('되돌리면 그 전 그대로', !back.notices?.['news:2026-12'] && !back.notices?.[`fee:${fee[0]?.id.slice(4)}`] && back.activity.length === r.activity.length, back.notices)
  check('한 일을 알린 날도 챙긴 날', lastTouchOf({ ...sent, activity: [] }).date === T && lastTouchOf({ ...sent, activity: [] }).what === '한 일 알리기' && careItemFor({ ...sent, activity: [] }, '2027-01-20')?.reason !== 'quiet', lastTouchOf(sent))
}
/* 말로 */
{
  const clients = [base(), base({ id: 'c2', companyName: '다움에너지' })]
  const go = (t: string, basic = true) => planCommand(normalizeSpoken(t), { clients: clients.map((c) => ({ id: c.id, companyName: c.companyName })), today: T, basic } as never) as { kind?: string; path?: string } | null
  for (const t of ['한솔테크 이번 달 한 일 보낼 글 써 줘', '한솔테크 12월 한 일 정리해서 보낼 글 만들어 줘', '한솔테크 한 일 알리기 열어 줘', '한솔테크 이번 달 한 일 고객한테 알리는 글 써 줘']) check(`말 — ${t}`, go(t)?.path === (/이번 달|12월/.test(t) ? '/ops/clients/c1?news=2026-12' : '/ops/clients/c1?news=1'), go(t))
  for (const t of ['한솔테크 방문 가능한 일정 문자 문구 써 줘', '한솔테크 만나기로 한 일정 알려 드려 줘', '한솔테크 성공한 일로 스레드 글 써 줘', '한솔테크 급한 일 보고해 줘', '한솔테크 부탁한 일 보내 줘']) check(`다른 말은 가로채지 않는다 — ${t}`, !/news=/.test(go(t)?.path ?? ''), go(t))
  check('말한 달을 연다', go('한솔테크 지난달 한 일 보낼 글 써 줘')?.path === '/ops/clients/c1?news=2026-11' && go('한솔테크 11월 한 일 보낼 글 써 줘')?.path === '/ops/clients/c1?news=2026-11', go('한솔테크 11월 한 일 보낼 글 써 줘'))
  check("구독 고객의 '월간 보고' 도 이 글로", go('한솔테크 월간 보고 만들어 줘')?.path === '/ops/clients/c1?news=1', go('한솔테크 월간 보고 만들어 줘'))
  check("대표 계정의 '월간 보고' 는 고객 화면 보고 그대로", /make=monthly/.test(go('한솔테크 월간 보고 만들어 줘', false)?.path ?? ''))
  check('내가 보는 돌아보기는 최근 기록 그대로', go('한솔테크 이번 달 한 일 정리해 줘')?.kind === 'history', go('한솔테크 이번 달 한 일 정리해 줘'))
  check('업체 없는 한 일 돌아보기는 그대로', go('이번 주 한 일 정리해 줘')?.kind === 'week', go('이번 주 한 일 정리해 줘'))
  check('오늘 한 일을 적는 말은 이 창이 아니다', !/news=1/.test(go('한솔테크 오늘 한 일 적어 줘')?.path ?? ''), go('한솔테크 오늘 한 일 적어 줘'))
}
/* D-1054 지금 어디까지 — 진행 상황 알리기 */
{
  const start = '2026-12-01T03:00:00.000Z'
  let r = base({ services: { venture: svc({ startedAt: start, dueDate: '2027-01-30', nextStep: '이사회 설득 자료' }), patent: { ...svc({}), status: 'not_started' } } })
  const plain = buildMonthNews(r, [], T, NOW_YM).lines
  check('진행 상황 — 진행 중인 업무만 · 읽히는 날짜', texts(plain, 'doing').length === 1 && /진행 중 \(목표 1\/30\)$/.test(texts(plain, 'doing')[0]), plain)
  check('진행 상황 — 손대지 않은 업무 · 내가 적은 다음 할 일은 고객 글에 없다', !texts(plain).some((t) => /특허|이사회|시작 전/.test(t)) && texts(plain, 'next', false).some((t) => /이사회/.test(t)), plain)
  // 순서를 적어 둔 업무 — 몇 단계까지 왔는지
  r = withSteps(r, 'venture', ['서류 받기', '신청서 쓰기', '신청하기', '보완 · 심사 챙기기', '확인서 받아 드리기'].map((text, i) => ({ id: `s${i}`, text })))
  r = withStepDone(r, 'venture', 's0', '2026-12-05')
  r = withStepDone(r, 'venture', 's1', '2026-12-18')
  const st = buildMonthNews(r, [], T, NOW_YM).lines
  check('진행 상황 — 5단계 중 2단계까지', texts(st, 'doing').some((t) => /5단계 중 2단계까지 마침 \(목표 1\/30\)$/.test(t)), st)
  check('진행 상황 — 보통 순서 그대로인 걸음은 켠 채(끝낸 날 · 다음 할 일)', texts(st, 'did').some((t) => /신청서 쓰기 \(12\/18\)$/.test(t)) && texts(st, 'next').some((t) => /— 신청하기$/.test(t)), st)
  const own = withSteps(r, 'venture', [{ id: 's0', text: '서류 받기', doneOn: '2026-12-05' }, { id: 'x1', text: '실장님 몰래 원가표 확인', doneOn: '2026-12-10' }, { id: 'x2', text: '까다로운 대표님 설득하기' }])
  const mine = buildMonthNews(own, [], T, NOW_YM).lines
  check('진행 상황 — 고쳐 적은 걸음은 꺼 둔 채', !texts(mine).some((t) => /몰래|까다로운/.test(t)) && texts(mine, undefined, false).filter((t) => /몰래|까다로운/.test(t)).length === 2, mine)
  check('이번 달 한 일에서는 걸음 글이 예전처럼 꺼진 채', !texts(buildMonthNews(r, [], T, YM).lines, 'did').some((t) => /신청서 쓰기/.test(t)))
  const all = r.services.venture.steps!.reduce((x, s) => withStepDone(x, 'venture', s.id, '2026-12-20'), r)
  check('진행 상황 — 모두 끝냈으면 마무리 중', texts(buildMonthNews(all, [], T, NOW_YM).lines, 'doing').some((t) => /5단계를 모두 마치고 마무리 중/.test(t)), buildMonthNews(all, [], T, NOW_YM).lines)
  // 신청 · 서류 · 돈
  const app = base({ services: {}, fundingApplications: [{ id: 'f1', programName: '창업성장기술개발', status: 'reviewing', submittedAt: '2026-11-20', applyDueDate: '2026-11-20', resultDueDate: '2027-01-15' }], fees: [{ id: 'm1', label: '12월 자문료', amount: 550000, dueDate: '2026-12-31', receivedAt: null, monthly: 'g' }] })
  const av = buildMonthNews(app, [], T, NOW_YM).lines
  check('진행 상황 — 심사 결과 · 돈 이야기는 없다', texts(av).some((t) => /창업성장기술개발/.test(t) && /1\/15 발표 예정/.test(t)) && !av.some((l) => l.group === 'fee'), av)
  const calls = [j({ entryType: 'call', content: '대표님 통화 — 일정 안내', entryDate: '2026-12-10', dueDate: '' })]
  check('진행 상황 — 통화한 날은 꺼 둔 채', texts(buildMonthNews(r, calls, T, NOW_YM).lines, 'did', false).some((t) => /통화드린 날/.test(t)))
  // 글 · 보냈어요
  const chosen = st.filter((l) => l.on)
  const text = newsText(r, chosen, NOW_YM, '미래컨설팅 최')
  check('진행 상황 글 — 인사 · 어디까지 · 묶음 이름 · 날짜 꼴', /^안녕하세요/.test(text) && text.includes('맡겨 주신 일이 지금 어디까지 왔는지 알려 드립니다.') && text.includes('[그동안 한 일]') && text.includes('[지금 하고 있는 일]') && !/\d{4}-\d{2}/.test(text) && !/월에 한 일/.test(text), text)
  const sent = withNoticeSent(r, newsNotice(r, chosen, NOW_YM, text, T), T).record
  check('[보냈어요] — 보낸 날마다 남는다', sent.notices?.[`news:now:${T}`] === T && newsTold(sent) === T && normalizeClientOps(sent).notices?.[`news:now:${T}`] === T, sent.notices)
  const later = '2027-01-12'
  const next = withStepDone(sent, 'venture', 's2', '2027-01-08')
  const nv = buildMonthNews(next, [], later, NOW_YM).lines
  check('다음 글에는 지난번에 알린 뒤 끝낸 것만', texts(nv, 'did').some((t) => /신청하기 \(1\/8\)/.test(t)) && !texts(nv, 'did').some((t) => /12\/18|12\/5/.test(t)), nv)
  check('달마다 한 일에는 그대로 다 들어간다', texts(buildMonthNews(sent, [], T, YM).lines, 'did', false).some((t) => /12\/18/.test(t)))

  /* 알릴 때 */
  const none = new Map()
  const due = (x: ClientOpsRecord, today = T, touch: ReturnType<typeof journalTouch> = none) => progressDue([x], today, touch).length
  check('2주 넘게 소식이 없으면 알릴 때', due(r) === 1 && progressDue([r], T, none)[0].days === 27, progressDue([r], T, none))
  check('업무 일기를 읽기 전에는 모른다', progressDue([r], T, null).length === 0)
  check('통화한 지 2주 안이면 아니다', due(r, T, journalTouch([j({ entryType: 'call', content: '대표님 통화', entryDate: '2026-12-20', dueDate: '', completedAt: '2026-12-20T03:00:00.000Z' })], T)) === 0)
  check('알린 뒤 2주는 조용 · 그 뒤 다시', due(sent, '2027-01-08') === 0 && due(sent, '2027-01-12') === 1, progressDue([sent], '2027-01-12', none))
  check('입금 안내만 보낸 것은 소식이 아니다', due({ ...r, notices: { 'fee:a': '2026-12-27' } }) === 1)
  check('업무만 하고 있어도(기록만 고침) 고객은 모른다', due({ ...r, activity: [{ id: 'a', at: '2026-12-27T03:00:00.000Z', kind: 'service_status', text: '벤처 진행', serviceKey: 'venture' }] as never }) === 1)
  check('계약 전 · 보관 · 진행 중인 일 없음 · 이제 막 시작', due({ ...r, status: 'waiting' }) === 0 && due({ ...r, archivedAt: '2026-12-20T00:00:00.000Z' }) === 0 && due(base({ services: { venture: svc({ status: 'done', completedAt: start }) } })) === 0 && due(base({ services: { venture: svc({ startedAt: '2026-12-20T03:00:00.000Z' }) } })) === 0)
  check('매달 받는 고객은 한 일 알리기가 챙긴다', due({ ...r, fees: [{ id: 'm', label: '1월 자문료', amount: 1, dueDate: '2027-01-31', receivedAt: null, monthly: 'g' }] as never }) === 0)
  check('사흘 안에 만날 약속이 있으면 만나서 말한다', due({ ...r, nextAction: '오후 2시 방문', nextActionDueDate: '2026-12-30' }) === 0 && due({ ...r, nextAction: '오후 2시 방문', nextActionDueDate: '2027-01-20' }) === 1)
  const skip = withNewsSkipped(r, NOW_YM, '2026-12-28T03:00:00.000Z')
  check('[2주 뒤에 다시]', due(skip) === 0 && due(skip, '2027-01-12') === 1 && due(withoutNewsSkipped(skip, NOW_YM)) === 1 && !!normalizeClientOps(skip).decided?.[newsKey(NOW_YM)], skip.decided)

  /* 말로 */
  const go = (text: string, basic = true) => {
    const p = planCommand(normalizeSpoken(text), { today: T, clients: [{ id: 'c1', companyName: '한솔테크(주)' }], basic } as never) as { kind?: string; path?: string } | null
    return p
  }
  for (const say of ['한솔테크 진행 상황 알릴 글 써 줘', '한솔테크 진행 상황 고객에게 보낼 문구 만들어 줘', '한솔테크 어디까지 됐는지 알려 드릴 글 써 줘', '한솔테크 진행 보고 만들어 줘'])
    check(`말 — ${say}`, go(say)?.path === '/ops/clients/c1?news=now', go(say))
  check('나에게 물은 것은 업체 업무 한 줄 그대로', !/news=now/.test(go('한솔테크 진행 상황 알려 줘')?.path ?? '') && !/news=now/.test(go('한솔테크 업무 어디까지 했어')?.path ?? ''), [go('한솔테크 진행 상황 알려 줘'), go('한솔테크 업무 어디까지 했어')])
  check("대표 계정의 '경과 보고' 는 고객 화면 보고 그대로", /make=progress/.test(go('한솔테크 경과 보고 만들어 줘', false)?.path ?? ''), go('한솔테크 경과 보고 만들어 줘', false))
}
/* D-1057 하루 걷기에서 나온 것 — 내부 글이 고객 글에 나가지 않게 · 틀린 말을 하지 않게 */
{
  const bad = ['주주명부 (차명 2명 정리 전)', '정관 — 퇴직금 규정 문제 있음', '재무제표 가수금 확인용', '부가세 신고서(매출 누락)', '4대보험 체납 내역', '등기부등본 압류 확인', '매출 누락 장부장', '차명 주주 확인서', '세금계산서 허위 의심', '임대차 분쟁 자료', '원천세 미납분', '벤처기업확인서 (갱신 안 함 예정)', '대표 신분증']
  check('서류 이름 뒤에 메모를 붙인 칸은 켜 두지 않는다', bad.every((x) => !openDoc(x)), bad.filter((x) => openDoc(x)))
  const good = ['사업자등록증', '법인등기부등본', '등기부등본 (말소사항 포함)', '주주명부', '주주명부 2026', '정관', '정관 사본', '재무제표(최근 3년)', '최근 3년 재무제표', '표준재무제표증명', '2025년 재무제표', '부가세 신고서', '부가가치세 과세표준증명', '부가세 신고서 2026년 1기', '국세 납세증명서', '지방세 완납증명서', '4대보험 가입자명부', '4대보험 완납증명서', '통장 사본', '임대차계약서', '벤처기업확인서', '중소기업확인서 (2026년)', '이노비즈 인증서', 'ISO 9001 인증서', '특허증', '공장등록증', '매출장', '세금계산서 합계표']
  check('서류 이름 그대로 · 연도 · 사본은 켠 채', good.every((x) => openDoc(x)), good.filter((x) => !openDoc(x)))
  console.log('기본 서류 가운데 꺼 두는 것:', DOCUMENTS.map((d) => d.label).filter((x) => !openDoc(x)).join(' / '))

  const work = (steps: object[], over: object = {}) => base({ services: { venture: svc({ startedAt: '2026-12-01T00:00:00.000Z', steps, nextStep: (steps as { doneOn?: string; text: string }[]).find((x) => !x.doneOn)?.text ?? '', ...over }) } })
  const now = (r: ClientOpsRecord, today = T) => buildMonthNews(r, [], today, NOW_YM).lines
  check('차례대로 끝냈으면 단계까지', texts(now(work([{ id: 'a', text: '서류 받기', doneOn: '2026-12-10' }, { id: 'b', text: '신청서 쓰기' }, { id: 'c', text: '신청하기' }])), 'doing').some((t) => /3단계 중 1단계까지 마침/.test(t)))
  const skipOne = texts(now(work([{ id: 'a', text: '서류 받기', doneOn: '2026-12-10' }, { id: 'b', text: '신청서 쓰기' }, { id: 'c', text: '신청하기', doneOn: '2026-12-12' }])), 'doing')
  check('건너뛰고 끝냈으면 몇 가지인지만', skipOne.some((t) => /3가지 중 2가지 마침/.test(t)) && !skipOne.some((t) => /단계까지/.test(t)), skipOne)

  /* 보낸 그날 */
  const sentDay = '2026-12-20'
  const sentAct = { id: 's', at: '2026-12-20T02:00:00.000Z', kind: 'note', text: '진행 상황 알리기 보냄', serviceKey: null, sent: { id: `news:now:${sentDay}` } }
  const same = base({ notices: { [`news:now:${sentDay}`]: sentDay }, services: { venture: svc({ steps: [{ id: 'a', text: '서류 받기', doneOn: sentDay }, { id: 'b', text: '신청하기' }], nextStep: '신청하기' }), policyFund: svc({ status: 'done', completedAt: '2026-12-20T06:00:00.000Z' }), patent: svc({ status: 'done', completedAt: '2026-12-20T01:00:00.000Z' }) } })
  const sameLines = now({ ...same, activity: [sentAct] as never })
  check('보낸 날 — 보낸 뒤에 끝낸 업무는 싣고 · 보내기 전에 끝낸 업무는 다시 싣지 않는다', sameLines.filter((l) => l.group === 'did' && /마무리/.test(l.text)).length === 1 && sameLines.some((l) => l.id === 'svc:policyFund' && l.on), sameLines)
  check('보낸 날 끝낸 걸음은 시각을 몰라 꺼 둔 채 묻는다', sameLines.some((l) => l.id === 'did-step:venture:a' && !l.on && /보낸 날/.test(l.why ?? '')), sameLines)
  check('보낸 다음 날부터는 예전 그대로', now({ ...same, activity: [sentAct] as never, services: { ...same.services, venture: { ...same.services.venture, steps: [{ id: 'a', text: '서류 받기', doneOn: '2026-12-21' }] } } } as never).some((l) => l.id === 'did-step:venture:a' && l.on))

  /* 성과 보고서 종이 */
  const own = work([{ id: 'a', text: '서류 받기', doneOn: '2026-12-10' }, { id: 'b', text: '매출 부풀린 것 고치기' }], { dueDate: '2027-01-10' })
  const paper = buildClientReport(own, T, 'year')
  check('성과 보고서 — 내가 적은 다음 할 일은 빼 둔다(진행 중 · 다음에 챙길 것 · 카톡 요약)', !/부풀린/.test(JSON.stringify(paper)) && !/부풀린/.test(reportKakao(paper)) && paper.inProgress[0].own === true && paper.next.length === 1, paper)
  check('켜면 들어간다', /부풀린/.test(JSON.stringify(buildClientReport(own, T, 'year', undefined, undefined, new Set(['venture'])))))
  const usual = buildClientReport(work([{ id: 'b', text: '신청하기' }]), T, 'year').inProgress[0]
  check('보통 순서 글은 그대로', usual.nextStep === '신청하기' && !usual.own, usual)
  const memoDoc = base({ customDocuments: [{ key: 'customdoc_x', label: '주주명부 (차명 2명 정리 전)', validMonths: 1, createdAt: '2026-12-01T00:00:00.000Z' }], documents: { customdoc_x: { received: true, issuedAt: '2026-12-15', fileName: 'a.pdf', fileSize: 1, storagePath: '', note: '', updatedAt: null } } })
  check('메모를 붙인 서류 칸의 만료도 종이에 적지 않는다', !/차명/.test(JSON.stringify(buildClientReport(memoDoc, T, 'year'))), buildClientReport(memoDoc, T, 'year').next)

  /* 끝냈던 업무를 다시 시작 */
  const doneAll = withSteps(base({ services: { venture: svc({ dueDate: '2026-02-01' }) } }), 'venture', stepsFromText('서류 받기\n신청하기'))
  const ended = { ...doneAll, services: { ...doneAll.services, venture: { ...doneAll.services.venture, status: 'done', completedAt: '2026-01-05T00:00:00.000Z', steps: doneAll.services.venture.steps!.map((s) => ({ ...s, doneOn: '2026-01-04' })) } } } as unknown as ClientOpsRecord
  const again = withService(ended, 'venture', { status: 'in_progress' })
  check('한참 전에 끝낸 업무를 다시 시작하면 첫 걸음부터 — 끝낸 표시 · 옛 목표일 없음 · 기록에 지난번 끝낸 날', again.services.venture.steps!.every((s) => !s.doneOn) && again.services.venture.nextStep === '서류 받기' && again.services.venture.dueDate === '' && /지난번 2026-01-05 끝냄/.test(again.activity[0].text) && !now(again).some((l) => /모두 마치고/.test(l.text)), again.services.venture)
  const oops = withService({ ...ended, services: { ...ended.services, venture: { ...ended.services.venture, completedAt: new Date().toISOString() } } } as never, 'venture', { status: 'in_progress' })
  check('방금 잘못 누른 완료를 되돌리면 끝낸 표시는 그대로', oops.services.venture.steps!.every((s) => s.doneOn) && oops.services.venture.dueDate === '2026-02-01')
}
console.log(`monthnews: ${pass} passed, ${fail} failed`)
if (fail) process.exit(1)
