/** D-1059 고객에게 나가는 글 — 이름 칸에 같이 적은 우리끼리 메모 · 판정 말 · 예상 금액 · 틀린 날짜가 들어가지 않게 */
import { billSvg, billText, buildBill, feeLines } from '../billPaper'
import { normalizeClientOps } from '../clientOpsService'
import type { ClientOpsRecord } from '../../types/clientOps'
import { apptSayName, isOthersMeet, publicName, sayName, sayTerms, toolSayName } from '../sayName'
import { agmRows, agmSeason } from '../agm'
import { withPlan } from '../hirePlan'
import { withFactValue } from '../customerFacts'
import { outboundNotices, withNoticeSent } from '../outbound'
import { bundleGroups, bundleNotice } from '../outboundBundle'
import { buildDecisions } from '../decisions'
import { feeSayName } from '../feeParts'
import { invoiceCopyText } from '../taxInvoice'
import { resendText } from '../docRequests'
import { applyNews, grantDocRequestMessage } from '../grants/grantApply'
import { josa } from '../../lib/josa'
import { customerLine } from '../customerLine'
import { companyWho } from '../customerWho'
import { nearForDay, nearText } from '../nearby'
import { buildClientReport, reportKakao, reportPeriods, reportPeriodWord } from '../clientReport'
import { careMessage } from '../clientCare'
import { answerFor } from '../clientAdvisor'
import { planCommand } from '../command/router'
import { perfRange } from '../command/perfRun'
import { todoDayLabel } from '../homeAsk/todoCommand'
import { registerCustomServices } from '../../content/clientOpsCatalog'
import { normalizeCustomService, toServiceMeta } from '../customServiceService'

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
/** 우리끼리 하는 말 — 고객 글에 하나라도 있으면 샌 것 */
const LEAK = /영업|%|깎|애매|부실|세무사|수수료|메모|명의신탁|가지급금|판정|예상|가능성|→|\?/
const svc = (over: object) => ({ status: 'in_progress', dueDate: '', nextStep: '', note: '', startedAt: null, completedAt: null, waitingSince: null, ...over })
const rec = (over: object = {}): ClientOpsRecord =>
  normalizeClientOps({ id: 'c1', companyName: '한솔테크(주)', representativeName: '김한솔', status: 'active', contactPhone: '010-1', contract: { signedAt: '2026-03-02' }, createdAt: '2026-03-02T00:00:00Z', updatedAt: '2026-03-02T00:00:00Z', ...over } as never)
const fee = (over: object) => ({ id: 'f1', serviceKey: null, kind: 'success', label: '성공보수', amount: 3_000_000, agentFee: null, agentName: '', agentPaidAt: null, dueDate: '', receivedAt: null, note: '', ...over })
const texts = (r: ClientOpsRecord) => outboundNotices([r], T, '이민수').map((n) => n.text)

/* 이름 */
const NAMES: [string, string][] = [
  ['성공보수 (김영업 20%)', '성공보수'], ['잔금(영업자 최영업 30%)', '잔금'], ['계약금 (깎아 주기로)', '계약금'], ['잔금 · 영업자 20% 별도', '잔금'], ['잔금 (영업자', '잔금'],
  ['벤처 재도전 — 서류 부실', '벤처 재도전'], ['명의신탁 주식 회수 (세무사 연결 20%)', '명의신탁 주식 회수'], ['수출바우처(자격 애매 — 보류 의견)', '수출바우처'],
  ['주주명부 (차명 2명 정리 전)', '주주명부'], ['경영 컨설팅 [월 30만]', '경영 컨설팅'],
  // 이름의 일부 — 그대로
  ['벤처인증 (혁신성장유형)', '벤처인증 (혁신성장유형)'], ['정책자금 · 정부지원금 (반복 신청)', '정책자금 · 정부지원금 (반복 신청)'], ['재무제표(최근 3년)', '재무제표(최근 3년)'], ['통장 사본(법인 명의)', '통장 사본'],
  ['2026 혁신바우처 - 2차', '2026 혁신바우처 - 2차'], ['창업도약패키지 — 일반형', '창업도약패키지 — 일반형'], ['K-스타트업 그랜드챌린지', 'K-스타트업 그랜드챌린지'], ['영업신고증', '영업신고증'], ['잔금 (부가세 별도)', '잔금 (부가세 별도)'],
  ['성공보수 3%', '성공보수 3%'], ['', ''], ['  ', ''],
]
for (const [a, b] of NAMES) check(`이름 '${a}' → '${b}'`, sayName(a) === b, sayName(a))
check('나머지 돈은 남은 …', feeSayName('성공보수 (김영업 20%) (나머지)') === '남은 성공보수' && feeSayName('잔금 (일부)') === '잔금', feeSayName('성공보수 (김영업 20%) (나머지)'))
check('곤란한 일은 이름 없이', publicName('가지급금 정리') === '' && publicName('벤처인증') === '벤처인증')
check('조건 글 — 우리끼리 말이 섞이면 쓰지 않는다', sayTerms('제품 인증이 나오면 — 안 주면 말하기') === '제품 인증이 나오면' && sayTerms('매출 10% 오르면') === '' && sayTerms('기보 승인 나면') === '기보 승인 나면')
check('도구 결과 이름', toolSayName('창업감면 판정') === '창업감면' && toolSayName('고용지원금 회차 일정') === '고용지원금' && toolSayName('판정') === '자료', [toolSayName('창업감면 판정'), toolSayName('판정')])

/* 약속 */
const APPTS: [string, string][] = [
  ['2차 미팅', '2차 미팅'], ['2차 미팅 — 깎아 달라고 함', '2차 미팅'], ['클로징 미팅', '미팅'], ['방문 (수임료 500 → 400 까지)', '방문'], ['명의신탁 상담', '상담'], ['김영업 이사 동행 방문', '방문'],
  ['공장 방문', '공장 방문'], ['가지급금 정리 방안 설명하러 현장 방문', '현장 방문'], ['기보 현장 실사', '기보 현장 실사'], ['청년 채용 지원금 상담', '청년 채용 지원금 상담'],
  // 괄호 · 쉼표 뒤에 적은 메모 — 만남 이름까지만(어디서 · 어떻게는 그대로)
  ['미팅 (사모님 반대)', '미팅'], ['대표님 미팅(까다로움)', '대표님 미팅'], ['정책자금 상담 (신용 6등급)', '정책자금 상담'], ['3차 미팅 [가격 협상]', '3차 미팅'], ['미팅, 계약 꼭 받기', '미팅'], ['미팅 / 돈 얘기', '미팅'],
  ['방문 계약서 들고', '방문'], ['사업장 방문 사인 받기', '사업장 방문'], ['미팅!! 중요', '미팅'], ['미팅(본사)', '미팅(본사)'], ['미팅(온라인)', '미팅(온라인)'], ['미팅 2차', '미팅 2차'], ['방문 상담', '방문 상담'], ['현장 미팅 (화남', '현장 미팅'],
]
for (const [a, b] of APPTS) check(`약속 '${a}' → '${b}'`, apptSayName(a) === b, apptSayName(a))
check('고객 없이 하는 만남', ['세무사 미팅', '팀 회의', '내부 회의', '노무사와 통화', '영업자 미팅'].every(isOthersMeet) && !['2차 미팅', '기보 현장 실사', '세무사 동행 방문', '월간 미팅', '은행 상담'].some(isOthersMeet))
{
  const meet = (nextAction: string, over: object = {}) => texts(rec({ nextAction, nextActionDueDate: '2026-12-29', ...over })).filter((t) => /일정 확인차/.test(t))
  check('약속 안내 — 메모 0', meet('2차 미팅 — 깎아 달라고 함 · 오후 2시').length === 1 && !LEAK.test(meet('2차 미팅 — 깎아 달라고 함 · 오후 2시')[0]), meet('2차 미팅 — 깎아 달라고 함 · 오후 2시'))
  check('세무사 미팅은 안내하지 않는다', meet('세무사 미팅 · 오후 2시').length === 0)
  check('보류로 옮긴 잠재고객의 예전 약속은 안내하지 않는다 · 계약 고객은 그대로', meet('방문', { status: 'waiting', contract: {}, sales: { stage: 'hold' } }).length === 0 && meet('방문', { sales: { stage: 'hold' } }).length === 1)
}
/* 돈 */
{
  const late = rec({ fees: [fee({ label: '성공보수 (김영업 20%)', dueDate: '2026-12-20' })] })
  const [notice] = outboundNotices([late], T, '이민수').filter((n) => n.kind === 'fee')
  const ask = () => buildDecisions(late, T, []).filter((d) => d.kind === 'money')
  const boxText = ask()[0]?.effect.type === 'copy' ? (ask()[0].effect as { text: string }).text : ''
  const core = '12월 20일(일) 입금 예정이었던 성공보수 300만원 건이 아직 확인되지 않아'
  check('보낼 안내 · 확인할 것 둘 다 메모 0', notice.text.includes(core) && /성공보수 3,000,000원의 입금 예정일\(12월 20일\)/.test(boxText) && !LEAK.test(notice.text + boxText), [notice?.text, boxText])
  const { record: sent } = withNoticeSent(late, notice, T)
  check('[보냈어요] 뒤 이레는 확인할 것에서도 묻지 않는다 · 그 뒤 다시', buildDecisions(sent, '2026-12-30', []).every((d) => d.kind !== 'money') && buildDecisions(sent, '2027-01-05', []).some((d) => d.kind === 'money'), buildDecisions(sent, '2026-12-30', []).map((d) => d.title))
  const m = (n: number, on: string) => fee({ id: `m${n}`, label: `${n}월 자문료`, amount: 300_000, dueDate: on, monthly: 'mm', kind: 'other' })
  const months = texts(rec({ fees: [m(10, '2026-10-25'), m(11, '2026-11-25'), m(12, '2026-12-10')] })).find((t) => /자문료/.test(t)) ?? ''
  check('여러 달 밀린 돈은 첫 달 날짜로 말하지 않는다', /10월 자문료 · 11월 자문료 · 12월 자문료 90만원 건이/.test(months) && !/10월 25일/.test(months), months)
  check('조건 글에 섞인 메모는 빼고 청구', texts(rec({ fees: [fee({ conditionKind: 'custom', conditionText: '기보 승인 나면 — 안 주면 세게', conditionMetAt: '2026-12-27' })] })).some((t) => /조건\(기보 승인 나면\)이 되어/.test(t)))
  check('세금계산서 품목', /품목: 성공보수\n/.test(invoiceCopyText(late, { label: '성공보수 (김영업 20%)', amount: 1_000_000, base: T, refundId: undefined, first: undefined } as never, 'extra' as never)))
}
/* 일 이름 */
{
  registerCustomServices([['custom_a', '가지급금 정리'], ['custom_b', '벤처 재도전 — 서류 부실'], ['custom_c', '경영 컨설팅 (세무사 연결 20%)']].map(([key, label]) => toServiceMeta(normalizeCustomService({ key, label }))))
  const done = { status: 'done', completedAt: '2026-12-24T03:00:00Z' }
  const secret = outboundNotices([rec({ services: { custom_a: svc(done) } })], T, '이민수').find((n) => n.kind === 'done')
  check('곤란한 일의 완료 안내 — 글에는 이름 없이 · 화면 제목에는 그대로', /맡겨 주신 일을 마무리했습니다/.test(secret?.text ?? '') && /가지급금 정리/.test(secret?.title ?? ''), secret)
  const mix = outboundNotices([rec({ services: { custom_a: svc(done), custom_c: svc(done) } })], T, '이민수').find((n) => n.kind === 'done')
  check('메모를 뗀 이름으로', /맡겨 주신 경영 컨설팅 일을 마무리했습니다/.test(mix?.text ?? ''), mix?.text)
  const reply = outboundNotices([rec({ services: { custom_b: svc({ status: 'waiting_client', waitingSince: '2026-12-15T03:00:00Z' }) } })], T, '이민수').find((n) => n.kind === 'reply')
  check('회신 부탁', !!reply && !LEAK.test(reply.text) && /벤처 재도전 진행을 위해/.test(reply.text), reply?.text)
  // D-1126 늦어진다고 알리는 글 · 계약 첫 안내의 마무리 예정일
  const late = (key: string) => outboundNotices([rec({ services: { [key]: svc({ startedAt: '2026-11-01T03:00:00Z', told: '2027-01-04', dueDate: '2027-01-20' }) } })], T, '이민수').find((n) => n.kind === 'late')
  check('늦어질 때 — 곤란한 일은 이름 없이 · 메모는 떼고', /맡겨 주신 일을 1월 4일\(월\)쯤 마무리할 예정이었는데/.test(late('custom_a')?.text ?? '') && /맡겨 주신 경영 컨설팅 일을/.test(late('custom_c')?.text ?? '') && !/가지급금|세무사/.test((late('custom_a')?.text ?? '') + (late('custom_c')?.text ?? '')), [late('custom_a')?.text, late('custom_c')?.text])
  const care = careMessage(rec({ services: { custom_a: svc(done), custom_c: svc(done) }, fundingApplications: [{ id: 'a', programName: '수출바우처(자격 애매)', institution: '', status: 'preparing', applyDueDate: '2027-01-10', resultDueDate: '', note: '', createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z' }] }), { reason: 'quiet' } as never, T, '이민수')
  check('안부 — 자연스러운 말 · 곤란한 일 · 메모 0', /함께한 일은 경영 컨설팅입니다/.test(care) && /1월 10일\(일\) 수출바우처 신청 마감을 챙기고/.test(care) && !LEAK.test(care), care)
}
/* 서류 */
{
  const req = (over: object) => ({ id: 'r', sentAt: '2026-12-20', sentAtIso: '2026-12-20T03:00:00Z', title: '', items: [{ label: '주주명부 (차명 2명 정리 전)', where: '' }], ...over }) as never
  const t = (over: object, today = T) => resendText(rec(), req(over), today)
  check('언제 부탁했는지', /12월 20일에 부탁드린/.test(t({})) && /12월 24일에 다시 부탁드린/.test(t({ resentAt: '2026-12-24' })) && /12월 23일까지 주시기로 하신/.test(t({ dueOn: '2026-12-23' })) && /앞서 부탁드린/.test(t({ sentAt: '2025-12-20' })), [t({ resentAt: '2026-12-24' }), t({ dueOn: '2026-12-23' })])
  check('서류 이름의 메모 0', /1\. 주주명부\n/.test(t({})) && !/차명/.test(t({})), t({}))
}
/* 신청 */
{
  const app = (over: object) => ({ id: 'a', programName: '수출바우처(자격 애매 — 보류 의견)', institution: '', status: 'preparing', applyDueDate: '2026-12-29', resultDueDate: '', submittedAt: null, resultAt: null, requestedAmount: null, approvedAmount: null, note: '', createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z', docs: [{ key: 'd1', label: '재무제표', state: 'todo' }], ...over }) as never
  const msg = (due: string) => grantDocRequestMessage(rec(), app({ applyDueDate: due }), T)
  check('마감이 내일 · 오늘 · 며칠 뒤 · 지남', /마감이 내일이라/.test(msg('2026-12-29')) && /마감이 오늘이라/.test(msg(T)) && /1월 1일\(금\)까지 부탁/.test(msg('2027-01-02')) && !/마감/.test(msg('2026-12-20')) && ![msg('2026-12-29'), msg('2027-01-02')].some((x) => /이번 주 안에/.test(x)), [msg('2026-12-29'), msg('2027-01-02'), msg('2026-12-20')])
  check('지난 발표일은 예정이라고 하지 않는다', !/예정/.test(applyNews(rec(), app({ resultDueDate: '2026-12-20' }), 'submitted', T).kakao) && /1월 5일\(화\) 예정/.test(applyNews(rec(), app({ resultDueDate: '2027-01-05' }), 'submitted', T).kakao))
  check('사업 이름의 메모 0', /'수출바우처'/.test(applyNews(rec(), app({}), 'selected', T).kakao))
  // D-1080 정책자금 신청 준비 — 서류 부탁 · 신청하는 날 안내 · 접수 소식에 우리끼리 하는 말 0
  const fund = (over: object = {}) => app({ programName: '중진공 창업자금(대표 신용 애매 — 수수료 3%)', fund: { org: 'kosme', key: 'startup', year: 2027 }, applyOpenDate: '2026-12-29', applyDueDate: '2026-12-30', docs: [{ label: '사업자등록증', done: false }], ...over })
  const day = outboundNotices([rec({ fundingApplications: [fund()] })], T, '이민수').find((n) => n.kind === 'apply')
  const all = [grantDocRequestMessage(rec(), fund() as never, T), applyNews(rec(), fund({ status: 'submitted' }) as never, 'submitted', T).kakao, day?.text ?? '', day?.title ?? '', ...(day?.piece?.lines ?? [])]
  check('정책자금 글 — 이름의 메모 · 내부 말 0 · 직접 내신다고', !!day && all.every((x) => x.includes('중진공 창업자금') || !x.includes('창업자금')) && !all.some((x) => LEAK.test(x) || /신용|3%/.test(x)) && day.text.includes('직접 내셔야'), all)
}
/* 판정 · 보고서 */
{
  check('D-1084 괄호로 끝나면 괄호 앞 글자를 본다 — 여러 낱말 · 겹 괄호 · 한 글자 괄호(주 · 금)는 읽는 소리대로', josa('연구전담요원 후보(학위 · 전공 · 경력)', '을/를').endsWith(')를') && josa('가람정밀(주)', '을/를') === '가람정밀(주)를' && josa('한솔테크(주)', '으로/로') === '한솔테크(주)로' && josa('재무 분석(크레탑) (새 것)', '은/는').endsWith(')은') && josa('12/25 (금)', '은/는').endsWith(')은') && josa('(주)', '을/를') === '(주)를', [josa('가람정밀(주)', '을/를'), josa('(주)', '을/를')])
  check('화면 말은 고객 말로', customerLine('연구소 설립 — 직원 수만 넣으면 바로 판정돼요') === '직원 수를 알려 주시면 확인해 드릴게요' && customerLine('절세 현황 3칸 · 주주 2명 — 원하는 결과를 고르세요') === '' && customerLine('후보 3곳 — 청년전용창업자금') === '후보 3곳 — 청년전용창업자금', customerLine('연구소 설립 — 직원 수만 넣으면 바로 판정돼요'))
  const insights = [{ key: 'policy-funding', label: '정책자금', tone: 'good', headline: '진행 가능성 높음 — 연 3천만원 예상', missing: [] }]
  const pitch = answerFor('pitch', { record: rec(), today: T, notices: [], insights } as never).copyText
  check('제안 문구 — 무엇을 볼지만', /· 정책자금\n/.test(pitch) && !LEAK.test(pitch), pitch)
}
/* D-1060 해가 바뀔 때 */
{
  const rp = rec({ fundingApplications: [{ id: 'a', programName: '수출바우처', institution: '', status: 'selected', applyDueDate: '', resultDueDate: '', submittedAt: '2026-09-01', resultAt: '2026-12-31', requestedAmount: null, approvedAmount: 30_000_000, note: '', createdAt: '2026-08-01T00:00:00Z', updatedAt: '2026-08-01T00:00:00Z' }] })
  const jan = reportPeriods(rp, '2027-01-02')
  const paper = buildClientReport(rp, '2027-01-02', jan.first)
  check('1월의 성과 보고서는 작년 한 해가 먼저', jan.first === 'lastYear' && jan.list.length === 4 && paper.from === '2026-01-01' && paper.to === '2026-12-31' && paper.money.length === 1 && reportPeriodWord(paper) === '2026년' && /2026년\(1\/1 ~ 12\/31\) 함께 만든 성과/.test(reportKakao(paper)), [jan, paper.from, paper.to, reportKakao(paper)])
  check('12월 · 4월 · 올해 계약한 곳은 예전 그대로', reportPeriods(rp, '2026-12-30').first === 'year' && reportPeriods(rp, '2026-12-30').list.length === 3 && reportPeriods(rp, '2027-04-01').list.length === 3 && reportPeriods(rec({ contract: { signedAt: '2027-01-02' } }), '2027-01-05').first === 'year' && reportPeriods(rp, '2027-03-02').first === 'year')
  const C = [{ id: 'c1', companyName: '한솔테크(주)', representativeName: '김한솔' }] as never
  const plan = (t: string, today = '2027-01-02') => planCommand(t, { today, clients: C, nowMin: 540 }) as unknown as { kind: string; ask?: unknown; items?: { date: string }[]; cmd?: { name?: string; date?: string } } | null
  check('작년 성과', JSON.stringify(plan('작년 성과 알려 줘')?.ask) === JSON.stringify({ span: 'lastYear', heard: '작년 성과' }) && JSON.stringify(perfRange('lastYear', '2027-01-02')) === JSON.stringify({ from: '2026-01-01', to: '2026-12-31', months: Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`), label: '2026년' }))
  const far = plan('12월 29일 한솔테크 미팅 넣어 줘')
  check('며칠 전에 지난 날은 말없이 열한 달 뒤에 넣지 않는다', far?.kind === 'todo' && far.ask === true && far.items?.[0].date === '2027-12-29', far)
  check('가까운 앞날 · 내년이라고 말한 날은 그대로', plan('1월 5일 한솔테크 미팅 넣어 줘')?.ask === undefined && plan('1월 5일 한솔테크 미팅 넣어 줘', '2026-12-30')?.items?.[0].date === '2027-01-05' && plan('내년 12월 20일 한솔테크 미팅 넣어 줘')?.items?.[0].date === '2028-12-20')
  check('먼 날은 해까지 보인다', todoDayLabel({ date: '2027-12-29', daily: false }, '2027-01-02') === '2027.12/29' && todoDayLabel({ date: '2027-01-05', daily: false }, '2026-12-30') === '1/5')
  const paid = (t: string) => { const p = plan(t); return `${p?.cmd?.name}|${p?.cmd?.date}` }
  check("이름에 '지난' 이 남지 않는다", paid('지난 금요일에 주차비 5천 원 썼어') === '주차비|2027-01-01' && paid('지난 12월 24일 케이크 3만 5천 원 썼어') === '케이크|2026-12-24', [paid('지난 금요일에 주차비 5천 원 썼어'), paid('지난 12월 24일 케이크 3만 5천 원 썼어')])
}
/* 부르는 말 */
check('회사 이름과 함께', companyWho(rec()) === '한솔테크(주) 대표님' && companyWho(rec({ representativeName: '', contactName: '박과장' })) === '한솔테크(주) 박과장님' && companyWho({ companyName: '' }) === '대표님', companyWho(rec({ representativeName: '', contactName: '박과장' })))

/* D-1070 하루에 여러 통 — 한 통으로 */
{
  const req = (id: string, sentAt: string, ...labels: string[]) => ({ id, sentAt, sentAtIso: `${sentAt}T01:00:00.000Z`, title: '서류 요청', items: labels.map((label) => ({ label, where: '' })) })
  const busy = rec({
    nextAction: '2차 미팅 — 깎아 달라고 함 · 오후 2시',
    nextActionDueDate: '2026-12-29',
    docRequests: [req('r1', '2026-12-20', '주주명부 (차명 2명 정리 전)', '정관'), req('r2', '2026-12-22', '통장 사본(법인 명의)')],
    fees: [fee({ id: 'f1', kind: 'balance', label: '잔금 (깎아 주기로)', amount: 2_000_000, dueDate: '2026-12-23' }), fee({ id: 'f2', kind: 'deposit', label: '중도금', amount: 1_000_000, dueDate: '2026-12-28' })],
  })
  const list = outboundNotices([busy, rec({ id: 'c2', companyName: '하나뿐(주)', fees: [fee({ dueDate: '2026-12-28' })] })], T, '이민수', undefined, null, '국민은행 123-45-678901')
  const groups = bundleGroups(list)
  const mine = groups.get('c1') ?? []
  const one = bundleNotice(mine)
  const text = one?.text ?? ''
  const at = (w: string) => text.indexOf(w)
  check('겹친 업체만 묶을 수 있다', groups.size === 1 && mine.length === 3 /* D-1103 서류 요청 둘은 이미 한 통 */ && !groups.has('c2'), [...groups].map(([k, v]) => [k, v.map((n) => n.kind)]))
  check('한 통 — 인사 · 머리말 · 끝인사는 한 번씩', text.split('안녕하세요').length === 2 && text.split('감사합니다').length === 2 && text.split('[서류]').length === 2 && text.split('이민수입니다').length === 2, text)
  check('차례 — 일정 → 서류 → 입금', at('[일정]') > 0 && at('[일정]') < at('[서류]') && at('[서류]') < at('[입금]') && one?.title === '일정 · 서류 · 입금' && text.includes('3가지'), text)
  check('저마다의 안내가 말한 것이 모두 들어 있다', ['내일 12월 29일', '오후 2시', '주주명부', '정관', '통장 사본', '잔금 200만원', '중도금 100만원', '모두 300만원', '국민은행 123-45-678901'].every((w) => text.includes(w)), text)
  check('같은 말을 두 번 하지 않는다', text.split('사진이나 PDF로').length === 2 && text.split('국민은행').length === 2, text)
  check('내부 메모는 묶어도 새지 않는다', !LEAK.test(text), text.match(LEAK))
  check('빼면 그만큼만 — 하나만 남으면 그 안내 그대로', !(bundleNotice(mine.filter((n) => n.kind !== 'fee'))?.text ?? '입금').includes('입금') && bundleNotice([mine[0]]) === mine[0] && bundleNotice([]) === null)
  // [보냈어요] 는 저마다의 기록에 — 다음 날 어느 것도 다시 뜨지 않는다
  let sent = busy
  for (const n of mine) sent = withNoticeSent(sent, n, T).record
  check('보낸 뒤에는 넷 다 빠진다', outboundNotices([sent], T, '이민수').length === 0, outboundNotices([sent], T, '이민수').map((n) => n.key))
  const wait = rec({ docRequests: [req('r1', '2026-12-20', '정관')], services: { venture: svc({ status: 'done', completedAt: '2026-12-27T03:00:00.000Z' }) } })
  const w = bundleNotice(bundleGroups(outboundNotices([wait], T, '')).get('c1') ?? [])?.text ?? ''
  check('마무리한 일도 같이', w.includes('[마무리한 일]') && w.includes('벤처인증') && !LEAK.test(w), w)
  check('첫 인사 같은 글은 묶지 않는다', outboundNotices([rec({ status: 'prospect', contract: {}, nextAction: '상담 신청 — 연락드리기', nextActionDueDate: T })], T, '').every((n) => !n.piece))
}

/* D-1107 ~ D-1109 채용 계획 · 직원 수 문턱 · 총회 · 임원 임기 글 — 내부 말 · 법 조문 번호 · '해 드린다' · 금액 · 판정이 없다 */
{
  const NO = /저희가\s|대행|신청해\s*드|신고해\s*드|등기해\s*드|작성해\s*드|제\d+조|과태료|벌금|가능성|예상|판정|모듈|D-\d|잉여금|\d+(?:,\d{3})+원|\d+만\s*원|undefined|null|NaN/
  const field = (label: string, value: string) => ({ id: `f_${label}`, group: 'people', label, value })
  const now = `${T}T03:00:00.000Z`
  const base = rec({ employeeCount: '4명', corporateNumber: '110111-1234567', customFields: [field('임원 임기', '대표이사 김한솔 2024-01-20 중임 · 3년이면 2027-01-20 만료 / 감사 이감사 2024-05-10 취임 · 정기총회까지 2027-03-31 만료'), field('결산월', '12월')] })
  const letters: [string, string][] = []
  for (const kind of ['youth', 'senior', 'woman', 'disabled', 'hire', 'convert', 'leave'] as const) {
    const r = withPlan(kind === 'woman' || kind === 'convert' ? { ...base, employeeCount: '12명' } : base, { kind, count: 2, when: '2027-01', said: '깎아 달라고 하심 그래도 1월에 뽑으신대' }, now)
    letters.push([kind, outboundNotices([r], T, '이민수').find((n) => n.kind === 'hire')?.text ?? ''])
  }
  letters.push(['staff', outboundNotices([withFactValue({ ...base, customFields: [] }, 'employeeCount', '12명', { source: 'meeting', asOf: '', now: '2027-01-05T03:00:00.000Z' })], '2027-01-05', '이민수').find((n) => n.kind === 'staff')?.text ?? ''])
  letters.push(['officer', outboundNotices([base], '2027-01-05', '이민수').find((n) => n.kind === 'officer')?.text ?? ''])
  letters.push(['officer-done', outboundNotices([base], '2027-04-05', '이민수').find((n) => n.kind === 'officer')?.text ?? ''])
  // D-1110 인증 · 특허 — 회사 정보 칸의 글에 섞인 내부 말이 고객 글로 나가지 않는다
  const rights = { ...base, customFields: [{ id: 'k1', group: 'credential' as const, label: '벤처기업', value: '확인번호 20240101-01 · 2027-06-10까지 · 수수료 협의 필요' }, { id: 'k2', group: 'credential' as const, label: '특허 (영업자 김부장 소개건)', value: '등록번호 10-1234567 · 등록일 2024-02-20' }] }
  letters.push(['keep', outboundNotices([rights], '2027-01-05', '이민수').find((n) => n.kind === 'keep')?.text ?? ''])
  letters.push(['agm', agmRows([base], agmSeason('2027-02-10'), '2027-02-10', '이민수')[0]?.text ?? ''])
  for (const [k, t] of letters) check(`새로 생긴 안내 · ${k}`, t.length > 60 && t.includes('김한솔 대표님') && !NO.test(t) && !LEAK.test(t.replace(/세무사|\d+%/g, '')) && !t.includes('깎아'), [t.match(NO)?.[0], t.replace(/세무사|\d+%/g, '').match(LEAK)?.[0], t])
}

/* 가는 김에 들러도 될지 여쭤볼 글(D-1121) — 서류 이름의 메모 · 다른 고객 이름 · 내부 까닭이 새지 않게 */
{
  const near = [
    rec({ id: 'n1', companyName: '가온정밀', businessAddress: '충북 청주시 흥덕구 1', nextAction: '2차 미팅 · 오후 2시', nextActionDueDate: '2027-01-20' }),
    rec({ id: 'n2', companyName: '나래푸드', representativeName: '남나래', businessAddress: '충북 청주시 흥덕구 2', docRequests: [{ id: 'r1', sentAt: '2027-01-05', items: [{ label: '주주명부 (차명 2명 정리 전)', keys: [] }, { label: '재무제표(최근 3년)', keys: [] }] }] }),
  ]
  const day = nearForDay(near, '2027-01-20', '2027-01-18', [])[0]
  const t = day?.list.here[0] ? nearText(day.list.here[0], day.area, '2027-01-20', '2027-01-18', '이민수') : ''
  check('들러도 될지 여쭤볼 글 — 서류 이름만 · 다른 고객 이름 0', t.includes('남나래 대표님') && t.includes('재무제표(최근 3년)') && !t.includes('차명') && !t.includes('가온정밀') && !LEAK.test(t.replace(/\?/g, '')), t)
}

/* 견적서 · 청구서(D-1124) — 돈 이름에 적은 메모 · 수수료 · 며칠 지났는지가 종이와 글에 새지 않게 */
{
  const r = rec({ fees: [fee({ label: '성공보수 (김영업 20%)', dueDate: '2026-12-20', agentFee: 600_000, agentName: '김영업', note: '안 주면 세게' })] })
  const doc = buildBill(r, { kind: 'bill', no: '1', on: T, until: '', lines: feeLines(r, T), vat: 'none', terms: '' }, { company: '미래', ceo: '이민수', bizNo: '', address: '', kind: '', phone: '', bank: '국민은행 1' })
  const out = `${billText(doc, r, '이민수')}\n${billSvg(doc).replace(/<[^>]+>/g, ' ')}`
  check('견적서 · 청구서 — 메모 · 수수료 · 지난 날 수 0', out.includes('성공보수') && !LEAK.test(out) && !/지남|20%/.test(out), out)
}

console.log(`고객 글 이름: ${pass} 통과 · ${fail} 실패`)
if (fail) process.exit(1)
