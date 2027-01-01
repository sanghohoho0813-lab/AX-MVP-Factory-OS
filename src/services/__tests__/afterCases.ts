/** D-1098 선정된 뒤 — 협약 · 회사 부담금 · 사업기간 · 결과보고 · 정산 / 융자는 원금 갚기 시작(지원사업 묶음에서 돌린다) */
import type { ClientOpsRecord, FundingAfter, FundingApplication } from '../../types/clientOps'
import { normalizeClientOps } from '../clientOpsService'
import { buildClientSchedule } from '../clientOpsSchedule'
import { buildDecisions, withDecisionAnswer } from '../decisions'
import { outboundNotices } from '../outbound'
import { applyAsks } from '../grants/applyFollow'
import { afterOpen } from '../grants/afterShape'
import { afterDates, graceEnd, graceYears, isLoanApp, nextAfter, withAfter } from '../grants/afterAward'
import { mergeClientEdits } from '../clientMerge'
import { inLetterOrder } from '../outboundBundle'
import { rateCut } from '../grants/rateCut'
import { buildYearPlan, yearPlanKakao } from '../yearPlan'
import { buildMonthNews } from '../monthNews'

const T = '2027-03-02'
const AT = `${T}T01:00:00.000Z`
const app = (over: Partial<FundingApplication>): FundingApplication => ({ id: 'a1', programName: '2027년 초기창업패키지', institution: '창업진흥원', status: 'selected', applyDueDate: '', submittedAt: '2027-02-01', resultAt: '2027-02-10', requestedAmount: null, approvedAmount: 50_000_000, note: '', noticeId: 'n1', docs: [], createdAt: AT, updatedAt: AT, ...over })
const rec = (...apps: FundingApplication[]): ClientOpsRecord => normalizeClientOps({ id: 'c1', companyName: '한솔테크', representativeName: '정한솔', status: 'active', createdAt: '2026-01-01T00:00:00Z', fundingApplications: apps } as never)

export function runAfter(check: (name: string, ok: boolean, got?: unknown) => void): void {
  const after = (f: FundingAfter, over: Partial<FundingApplication> = {}) => rec(app({ after: f, ...over }))
  const words = (r: ClientOpsRecord, today = T) => afterDates(r.fundingApplications[0]).map((d) => `${d.word}@${d.on}`).concat(nextAfter(r.fundingApplications[0], today)?.word ?? '-')
  const ev = (r: ClientOpsRecord, today = T) => buildClientSchedule(r, today).filter((e) => e.id.includes('funding-after')).map((e) => `${e.date} ${e.title}`)
  const ob = (r: ClientOpsRecord, today = T) => outboundNotices([r], today, '', [r], []).filter((n) => n.kind === 'apply')

  const r1 = after({ agreeBy: '2027-03-08', ownBy: '2027-03-10', endOn: '2027-11-30', reportBy: '2027-12-31' })
  check('AW1 적은 날만 · 이른 차례 · 지금 챙길 것은 협약', words(r1).join('|') === '협약 마감@2027-03-08|회사 부담금 넣기@2027-03-10|사업기간 끝@2027-11-30|결과보고 · 정산@2027-12-31|협약 마감', words(r1))
  check('AW2 일정에 네 줄 · 사업 이름', ev(r1).length === 4 && ev(r1)[0] === '2027-03-08 협약 마감 — 2027년 초기창업패키지', ev(r1))
  check('AW3 떨어졌거나 아직인 건 · 안 적은 건은 줄 0', ev(after({ endOn: '2027-11-30' }, { status: 'rejected' })).length === 0 && ev(rec(app({}))).length === 0)
  check('AW4 저장했다 읽어도 그대로 · 이상한 값은 버린다', JSON.stringify(normalizeClientOps(JSON.parse(JSON.stringify(r1))).fundingApplications[0].after) === JSON.stringify(r1.fundingApplications[0].after) && rec(app({ after: { agreeBy: '3월', endOn: '' } as never })).fundingApplications[0].after === undefined)

  const agreed = withAfter(r1, 'a1', { agreedOn: '2027-03-05', ownNone: true })
  check('AW5 협약을 맺고 · 낼 돈이 없으면 그 두 날은 내려간다 · 다른 날은 그대로', words(agreed).join('|') === '사업기간 끝@2027-11-30|결과보고 · 정산@2027-12-31|사업기간 끝', words(agreed))
  check('AW6 되돌리기 · 지운 날은 칸도 없다', afterDates(withAfter(agreed, 'a1', { agreedOn: undefined, ownNone: undefined }).fundingApplications[0]).length === 4 && !('endOn' in (withAfter(r1, 'a1', { endOn: '' }).fundingApplications[0].after ?? {})))
  const closed = withAfter(agreed, 'a1', { closedOn: '2027-12-20' })
  check('AW7 정산까지 마치면 챙길 것 0 · 묻지 않는다', afterDates(closed.fundingApplications[0]).length === 0 && applyAsks(closed, '2028-01-10').every((q) => q.kind === 'paid'), applyAsks(closed, '2028-01-10'))

  // 갚는 돈인지
  const kind = (o: Partial<FundingApplication>) => isLoanApp(app({ noticeId: undefined, docs: undefined, ...o }))
  check('AW8 갚는 돈 가르기 — 공고로 만든 건 · 이름 · 모르면 묻는다 · 고른 것이 먼저', isLoanApp(app({})) === false && kind({ programName: '중진공 창업기업지원자금' }) === true && kind({ programName: '신용보증기금 보증' }) === true && kind({ programName: '수출바우처' }) === false && kind({ programName: '기업은행 상담' }) === null && kind({ programName: '기업은행 상담', after: { loan: true } }) === true && isLoanApp(app({ fund: { org: 'kosme', key: 'startup', year: 2027 } })) === true, [kind({ programName: '중진공 창업기업지원자금' }), kind({ programName: '수출바우처' }), kind({ programName: '기업은행 상담' })])
  const loan = app({ noticeId: undefined, docs: undefined, programName: '중진공 창업기업지원융자', fund: { org: 'kosme', key: 'startup', year: 2027 }, executedAmount: 100_000_000, executedAt: '2027-02-15', after: { repayFrom: '2029-02-15', endOn: '2027-11-30' } })
  check('AW9 융자는 원금 갚기만 · 거치 기간은 공고에 적힌 것', ev(rec(loan)).join() === '2029-02-15 원금 갚기 시작 — 중진공 창업기업지원융자' && graceYears(loan).join() === '2,3,4' && graceEnd('2028-02-29', 2) === '2030-02-28' && graceEnd('', 2) === '', [ev(rec(loan)), graceYears(loan)])
  check('AW9b 소상공인 자금의 거치도', graceYears(app({ fund: { org: 'semas', key: 'general', year: 2027 } })).every((n) => n === 2), graceYears(app({ fund: { org: 'semas', key: 'general', year: 2027 } })))

  // 확인할 것
  const ask = (r: ClientOpsRecord, today: string) => applyAsks(r, today).map((q) => `${q.kind}${q.days}`).join()
  check('AW10 선정된 지 열흘 — 사업기간을 묻는다 · 그 전 · 다섯 달 뒤는 묻지 않는다', !ask(rec(app({})), '2027-02-15').includes('dates') && ask(rec(app({})), '2027-02-20').includes('dates10') && !ask(rec(app({})), '2027-08-20').includes('dates'), [ask(rec(app({})), '2027-02-20')])
  check('AW11 협약 마감 날 — 맺었는지 · 맺었으면 안 묻는다', ask(r1, '2027-03-08').includes('agree0') && !ask(agreed, '2027-03-08').includes('agree'))
  check('AW12 결과보고 마감 날 — 끝났는지', ask(agreed, '2027-12-31').includes('closed0'))
  check('AW13 사업이 끝났는데 결과보고 날을 모르면 묻는다', ask(after({ agreedOn: '2027-03-05', endOn: '2027-11-30' }), '2027-12-01').includes('dates1'))
  check('AW14 갚는 돈 · 모르는 건에는 협약을 묻지 않는다', !/agree|dates|closed/.test(ask(rec(loan), '2027-03-20')) && !/dates/.test(ask(rec(app({ noticeId: undefined, docs: undefined, programName: '기업은행 상담' })), '2027-03-20')))
  const d = buildDecisions(r1, '2027-03-10', []).find((x) => x.id.startsWith('apply:agree'))!
  const yes = d ? withDecisionAnswer(r1, d, 'yes', [], '2027-03-10T01:00:00Z') : r1
  check('AW15 확인할 것 — [맺었어요] = 협약 날로 적음 · 다른 날 그대로', /협약을 맺었나요/.test(d?.title ?? '') && yes.fundingApplications[0].after?.agreedOn === '2027-03-08' && yes.fundingApplications[0].after?.reportBy === '2027-12-31', [d?.title, d?.why, yes.fundingApplications[0].after])
  const c = buildDecisions(agreed, '2028-01-05', []).find((x) => x.id.startsWith('apply:closed'))!
  const done = c ? withDecisionAnswer(agreed, c, 'yes', [], '2028-01-05T01:00:00Z') : agreed
  check('AW16 [끝났어요] = 오늘 마친 것으로', done.fundingApplications[0].after?.closedOn === '2028-01-05', [c?.title, done.fundingApplications[0].after])

  // 보낼 안내
  const n1 = ob(r1)
  check('AW17 협약 엿새 전 — 한 줄 · 부르는 말 · 날짜 · 금액 0 · 불이익 단정 0', n1.length === 1 && n1[0].title === '2027년 초기창업패키지 협약 마감 · 6일 뒤' && /정한솔 대표님/.test(n1[0].text) && /3월 8일/.test(n1[0].text) && !/만원|억|취소|환수|선정되/.test(n1[0].text), n1)
  const sent = { ...r1, notices: { [n1[0].key.split('|')[1]]: T } } as ClientOpsRecord
  check('AW18 [보냈어요] 뒤에는 그다음 날(회사 부담금)이 가까우면 그것 · 열쇠는 저장해도 남는다', ob(sent, '2027-03-04').map((n) => n.title).join().includes('회사 부담금') && Object.keys(normalizeClientOps(JSON.parse(JSON.stringify(sent))).notices ?? {}).length === 1, ob(sent, '2027-03-04').map((n) => n.title))
  check('AW19 멀면 조용 · 결과보고는 세 주 전 · 원금은 두 달 전부터', ob(agreed, '2027-06-01').length === 0 && ob(agreed, '2027-12-12').some((n) => /결과보고 · 정산 · 19일 뒤/.test(n.title)) && ob(rec(loan), '2028-12-20').some((n) => /원금 갚기 시작/.test(n.title) && n.kindWord === '대출 안내') && ob(rec(loan), '2028-10-01').length === 0, [ob(agreed, '2027-12-12').map((n) => n.title), ob(rec(loan), '2028-12-20').map((n) => n.title)])

  // 탭을 둘지
  const keep = (o: Partial<FundingApplication>, today = T) => afterOpen(app({ successFeeId: 'f1', executedAmount: 50_000_000, executedAt: '2027-02-20', ...o }), today)
  check('AW27 성공보수를 걸고 입금까지 적어도 탭이 남는다 — 마칠 때까지', keep({}) && keep({ after: { reportBy: '2027-12-31' } }, '2027-10-01') && !keep({ after: { reportBy: '2027-12-31', closedOn: '2027-12-30' } }, '2027-12-31') && !keep({}, '2027-09-01') && !keep({ status: 'rejected' }))
  check('AW28 대출은 원금을 갚기 시작할 때까지 · 안 적었으면 두 달', keep({ ...loan, executedAt: '2027-02-15' }) && !keep({ ...loan, after: undefined, executedAt: '2026-11-01' }) && keep({ ...loan, after: undefined, executedAt: '2027-02-15' }) && !keep({ ...loan, after: { repayFrom: '2027-02-01' } }))

  // 이자 낮추기
  const big = { ...rec(app({ noticeId: undefined, docs: undefined, programName: '중진공 창업기업지원융자', fund: { org: 'kosme', key: 'startup', year: 2026 }, executedAmount: 100_000_000, executedAt: '2026-03-02' })), employeeCount: '24명' } as ClientOpsRecord
  const cut = (r: ClientOpsRecord) => rateCut(r, r.fundingApplications[0])
  const fund = (o: Partial<FundingApplication>, people = '24명') => ({ ...big, employeeCount: people, fundingApplications: [{ ...big.fundingApplications[0], ...o }] }) as ClientOpsRecord
  check('AW23 중진공 변동금리 · 나온 지 1년 · 큰 회사만', cut(big)?.on === '2027-03-02' && cut(fund({}, '6명')) === null && cut(fund({ fund: { org: 'kosme', key: 'youth', year: 2026 } })) === null && cut(fund({ executedAt: '2025-03-02' })) === null && cut(fund({ executedAmount: undefined, executedAt: undefined })) === null, cut(big))
  check('AW24 소상공인은 신용취약자금만(작은 회사도)', /0\.5%p/.test(cut(fund({ fund: { org: 'semas', key: 'weak', year: 2027 } }, '2명'))?.tip ?? '') && cut(fund({ fund: { org: 'semas', key: 'growth', year: 2027 } }, '2명')) === null)
  const r24 = ob(big)
  check('AW25 1년이 된 날부터 한 통 — 해당된다고 하지 않고 같이 확인 · 석 달 뒤엔 조용 · 하루 전엔 없음', r24.length === 1 && /융자를 받으신 지 1년/.test(r24[0].text) && /해당되시는지 같이 확인/.test(r24[0].text) && !/%p|만원|억/.test(r24[0].text) && ob(big, '2027-06-10').length === 0 && ob(big, '2027-03-01').length === 0, r24)
  check('AW26 [보냈어요] 뒤에는 조용 · 일정에도 그날', ob({ ...big, notices: { [r24[0].key.split('|')[1]]: T } } as ClientOpsRecord).length === 0 && ev(big).join() === '2027-03-02 이자 낮추기 신청해 볼 때 — 중진공 창업기업지원융자', ev(big))

  // 독립 검토에서 나온 것
  const past = ev(rec(app({ after: { agreedOn: '2026-03-05', ownNone: true, endOn: '2027-02-20', reportBy: '2027-04-15' } }), loan), T)
  const ended = buildClientSchedule(rec(app({ after: { agreedOn: '2026-03-05', ownNone: true, endOn: '2027-02-20', reportBy: '2027-02-25' } })), T).filter((e) => e.id.includes('funding-after'))
  check('AW29 지난 사업기간 끝은 끝난 줄 · 지난 결과보고는 아직 할 일', past.length === 3 && ended.map((e) => `${e.id.split(':')[2]}=${e.done}`).join() === 'end=true,report=false', ended.map((e) => [e.id, e.done]))
  const own0 = (f: FundingAfter) => ob(after({ agreeBy: '2027-03-08', ...f }))[0]?.text ?? ''
  check('AW30 낼 돈이 없거나 이미 넣었으면 협약 안내에 그 돈을 묻지 않는다', /서류와 회사가 내는 돈이/.test(own0({})) && /협약에 필요한 서류가 준비/.test(own0({ ownNone: true })) && /협약에 필요한 서류가 준비/.test(own0({ ownOn: '2027-03-01' })), [own0({}), own0({ ownNone: true })])
  check('AW31 공고로 만든 지원금 이름에 자금이 들어도 대출이라 하지 않는다 · 손으로 적은 것은 묻는다', isLoanApp(app({ programName: '창업기업 사업화자금 지원사업' })) === false && kind({ programName: '마케팅 자금' }) === null && kind({ programName: '소상공인 정책자금' }) === true && kind({ programName: '중진공 창업기반지원자금' }) === true && isLoanApp(app({ programName: '경기도 중소기업 운전자금 융자' })) === true)
  const late = yearPlanKakao(buildYearPlan(rec(app({ after: { agreedOn: '2026-03-05', ownNone: true, endOn: '2027-02-20', reportBy: '2027-04-15' } })), [], [], T))
  check('AW32 고객 일정표에 지난 사업기간 끝을 지난 기한이라고 싣지 않는다', !/지난 기한/.test(late) && /결과보고/.test(late), late)
  const soon = yearPlanKakao(buildYearPlan(fund({ executedAt: '2026-08-02' }), [], [], T)).split('\n').filter((l) => /이자 낮추기/.test(l))
  check('AW33 이자 낮추기는 확인할 때로 · 갚지 않는 돈으로 고른 건은 없다', soon.length === 1 && /\(확인\)$/.test(soon[0]) && cut(fund({ after: { loan: false } })) === null, soon)
  const mix = ob({ ...rec(app({ after: { agreeBy: '2027-03-08' } })), fees: [{ id: 'f1', label: '잔금', amount: 1_000_000, dueDate: T, receivedAt: null, serviceKey: null }] } as unknown as ClientOpsRecord)
  check('AW34 한 통으로 묶으면 돈 이야기가 맨 뒤', mix.length === 1 && inLetterOrder([{ piece: { head: '입금', lines: [] } }, { piece: { head: '협약 마감', lines: [] } }] as never)[0].piece?.head === '협약 마감', mix.map((n) => n.piece))

  // 두 기기
  const pc = withAfter(r1, 'a1', { agreedOn: '2027-03-05' })
  const phone = withAfter(r1, 'a1', { reportBy: '2028-01-15' })
  const m = mergeClientEdits(r1, pc, phone)
  check('AW20 두 기기에서 다른 날을 고쳐도 둘 다 남는다', m.conflicts.length === 0 && m.merged.fundingApplications[0].after?.agreedOn === '2027-03-05' && m.merged.fundingApplications[0].after?.reportBy === '2028-01-15', [m.conflicts, m.merged.fundingApplications[0].after])

  // 1년 일정표 · 월간
  const plan = buildYearPlan(agreed, [], [], T)
  const mine = plan.months.flatMap((x) => x.items).filter((x) => /초기창업패키지/.test(x.title))
  check('AW21 1년 일정표 — 사업기간 끝 · 결과보고(놓치면 끝)', mine.map((x) => `${x.title}${x.hard ? '!' : ''}`).join('|') === '사업기간 끝 — 2027년 초기창업패키지|결과보고 · 정산 — 2027년 초기창업패키지!' && /12\.31 결과보고 · 정산/.test(yearPlanKakao(plan)), mine.map((x) => x.title))
  const news = buildMonthNews(agreed, [], '2027-11-26', '2027-11').lines
  check('AW22 월간 알림 — 진행 중 · 앞으로(사업기간 끝)', news.some((x) => x.group === 'next' && /사업기간 끝 \(11\/30\)/.test(x.text)) && news.some((x) => x.group === 'doing' && /진행 중 \(11\/30까지\)/.test(x.text)), news.map((x) => `${x.group}:${x.text}`))
}
