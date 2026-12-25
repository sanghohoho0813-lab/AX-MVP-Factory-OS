/**
 * D-681 고객성장관리 P0 — 규칙 시험(portalGrowthRules · portalGrowth 의 순수 부분).
 *  REP: 기간(한국 날짜 · 2주 · 1개월 · 월말 · 연말 · 지난 보고 이후) · 초안 줄(끝낸 일 · 진행 · 선정/입금 따로 · 부탁 5 · 보완 먼저 · 다음 30일 4)
 *       · 내부 글 꺼짐 · 수수료 · 메모 0 · 발행 모양(켠 줄만) · 안내 문구(내부 id · 금액 0)
 *  USE: 사용 상태(연결 전 · 가입 안내 · 안 오심 · 사용 중 · 30일 · 멈춤 · 끊음)
 *  RULE: 후속 업무(3일 · 14일 · 30일 · 새 주기 = 새 열쇠 · 풀리면 빠짐 · 연습 모드 방문 규칙 건너뜀)
 *  OFF: 0033 없음 · 되돌림(실행 권한 없음) 알아보기 — 다른 오류는 '꺼짐' 으로 숨기지 않음
 *  REN: (D-684) 계약 끝나는 날 · 재계약 — 예전 기록 '' · 1년 · 2년 · 윤년 · 30일 창 · 7일 급함 · 1주년과 겹치지 않음 · 연락 = 7일 뒤 ·
 *       [재계약했어요] 새 기간 · 두 번 눌러도 한 번 · 문구 · 재계약 전 연간 보고 줄(보고 공백 · 월말 줄 대신) · [열기] 종류 · 계약 완료 기간
 *  RES: (D-685) 공유한 결과 자료 7일 안 열어 봄 — 6일 0 · 7일 한 줄 · 여럿이면 한 줄 n개 · 누구라도 열면 빠짐 · 기록 전 공유는 안 셈 · 멈춘 연결 0 ·
 *       0034 없으면(since 없음) 0 · 연습 모드 0 · 시각 모양 달라도 · 차례 · [열기] 는 탭만 · 열람 종류 읽기(모르는 종류 건너뜀)
 *  ASK: (D-976) 답을 기다리는 고객 문의 — 온 날 0 · 다음 날부터 한 줄 · 여럿이면 한 줄 n건 · 멈춘 연결 0 · 둘째 계정 · 못 읽으면 0 · 맨 앞 차례 · [열기] 가 갈 문의
 *  DOC: (D-977) 고객 화면으로 주고받는 서류 · 부탁한 조치 — 올린 서류 확인 전(다음 날부터 · 어느 연결이든) · 요청한 서류 3일째 안 올림(활성 연결만 · 다시 요청한 날부터) · 기한 지난 부탁 · 차례 · 안내 문구
 *  NEW: (D-686) 고객 화면 '새 결과 자료'(대표 고객 화면 보기 = 서버 0035 와 같은 규칙) — 그 계정 연결만 · 기록 전 공유 아님 · 그 계정이 열면 빠짐 · 다른 계정이 연 것은 안 셈
 *  REC: (D-689) 담당자가 고른 추천 — 공고 후보(맞음 · 확인 필요만 · 닫힌 것 0 · 금액 글 0 · 근거 한 줄 · 마감 · http 주소만) · 먼저 제안할 것 후보(금액 0) ·
 *       이미 올린 것 표시 · 금액 · 점수 막기 · 마감 글 · 관심 후속 줄(연락한 날 뒤만 · 한 업체 한 줄 · 내린 추천 0 · 맨 앞) · 꺼짐 알아보기
 *  SUB: (D-1008) 받은 고용지원금 — 받은 회차만 · 지원금마다 한 줄 · 이름 0 · 신청 건과 두 번 0 · 초안 · 안부 문구 같은 숫자
 */
import { normalizeClientOps } from '../clientOpsService'
import { buildClientReport, reportKakao } from '../clientReport'
import { subsidyBookOf, subsidyLeftText } from '../subsidyIncome'
import type { ClientOpsRecord } from '../../types/clientOps'
import {
  ASK_MAX,
  NEXT_MAX,
  REPORT_KIND_LABEL,
  buildReportDraft,
  contractStart,
  daysBetween,
  defaultPeriod,
  draftPayload,
  draftPeriod,
  hasActiveWork,
  periodUsable,
  periodsFor,
  portalFollowUps,
  portalInviteText,
  portalUsage,
  reportNoticeText,
  shiftDay,
  type PortalSeen,
} from '../portalGrowthRules'
import { growthErrorText, isGrowthOff, reportCustomerUrl } from '../portalGrowth'
import { contractEndText, currentTermEnd, endAfterYears, renewalDefaultEnd, renewalState, renewalYears, withRenewal } from '../contractRenewal'
import { careLeftText, careList, careMessage, careSnoozeUntil, withCareContactFor } from '../clientCare'
import { DOC_REVIEW_WAIT_DAYS, DOC_UPLOAD_MAX_DAYS, DOC_UPLOAD_WAIT_DAYS, heldDocTypes, isHeldDoc, waitingPortalDocs, REQUEST_WAIT_DAYS, RESULT_UNSEEN_DAYS, followUpReportKind, newResultIds, periodLabelFor, portalDocNudgeText, type OpenRequestLite, type PendingActionLite, type PendingDocLite, type SharedResultLite } from '../portalGrowthRules'
import { withContractClose } from '../salesContract'
import { RECO_LIMIT, amountIn, cleanLink, grantCandidates, pendingInterests, recoDeadlineText, recoInputProblem, recoInterestFollowUps, refKey, taskCandidates } from '../portalRecoRules'
import { isRecoOff, recoErrorText } from '../portalReco'
import type { GrantMatch } from '../grants/grantMatch'
import { firstWeekSteps, growthFixText, probeState } from '../growthStatus'

let passed = 0
let failed = 0
function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) {
    passed += 1
    console.log('PASS ', name)
  } else {
    failed += 1
    console.log('FAIL ', name, detail === undefined ? '' : JSON.stringify(detail).slice(0, 900))
  }
}

const today = '2026-11-27'
const svc = (status: string, extra: Record<string, unknown> = {}) => ({ status, dueDate: '', nextStep: '', note: '', startedAt: null, completedAt: null, waitingSince: null, ...extra })
const base = (over: Partial<ClientOpsRecord> = {}): ClientOpsRecord =>
  normalizeClientOps({
    id: 'c1',
    workspaceId: null,
    companyName: '(주)에이정밀',
    representativeName: '김에이',
    status: 'active',
    createdAt: '2026-01-05T00:00:00Z',
    updatedAt: '2026-01-05T00:00:00Z',
    notes: '수수료 300만원 협의 — 비밀',
    ...over,
  } as Partial<ClientOpsRecord>)

// ---------------- 기간 ----------------
check('REP-01a 최근 2주 = 오늘 포함 14일', JSON.stringify(draftPeriod('2w', base(), today)) === JSON.stringify({ from: '2026-11-14', to: today }))
check('REP-01b 최근 1개월 = 한 달 전 다음 날부터', JSON.stringify(draftPeriod('1m', base(), today)) === JSON.stringify({ from: '2026-10-28', to: today }))
check('REP-01c 3/31 의 1개월 = 3/1 부터(2월 말일로 맞춘 뒤 다음 날)', draftPeriod('1m', base(), '2026-03-31').from === '2026-03-01', draftPeriod('1m', base(), '2026-03-31'))
check('REP-01d 1/10 의 2주 = 전해 12/28 부터(연말 넘김)', draftPeriod('2w', base(), '2026-01-10').from === '2025-12-28')
check('REP-01e 지난 보고 이후 = 지난 보고 끝 다음 날 · 없으면 1개월', draftPeriod('since_last', base(), today, '2026-11-13').from === '2026-11-14' && draftPeriod('since_last', base(), today, null).from === '2026-10-28')
check('REP-01f 지난 보고 끝이 오늘이면 오늘 하루', draftPeriod('since_last', base(), today, today).from === today)
check('REP-01g 올해 = 1/1', draftPeriod('year', base(), today).from === '2026-01-01')
check('REP-01h 날짜 더하기 · 날 수(윤년 2/29)', shiftDay('2028-02-28', 1) === '2028-02-29' && daysBetween('2026-11-24', today) === 3 && daysBetween('bad', today) === 0)

// ---------------- 초안 ----------------
const rec = base({
  services: {
    ...base().services,
    incorporation: svc('done', { completedAt: '2026-11-20T03:00:00Z' }), // 한국 · 세계 시각 모두 11/20
    venture: svc('in_progress', { nextStep: '대표 개인 채무 확인 후 진행(내부)', dueDate: '2026-12-10' }),
    patent: svc('waiting_client'),
    policyFund: svc('done', { completedAt: '2026-09-01T00:00:00Z' }), // 기간 밖
  } as ClientOpsRecord['services'],
  fundingApplications: [
    { id: 'f1', programName: '창업도약 패키지', status: 'selected', resultAt: '2026-11-20', approvedAmount: 50_000_000, executedAmount: 30_000_000, executedAt: '2026-11-25', applyDueDate: '', resultDueDate: '' },
    { id: 'f2', programName: '혁신바우처', status: 'selected', resultAt: '2026-11-21', approvedAmount: 20_000_000, executedAmount: null, executedAt: null, applyDueDate: '', resultDueDate: '' },
    { id: 'f3', programName: '수출지원', status: 'preparing', resultAt: null, approvedAmount: null, applyDueDate: '2026-12-05', resultDueDate: '' },
    { id: 'f4', programName: '먼 공고', status: 'preparing', resultAt: null, approvedAmount: null, applyDueDate: '2027-03-01', resultDueDate: '' },
  ] as unknown as ClientOpsRecord['fundingApplications'],
})
const docs = [
  { id: 'd1', title: '사업자등록증', status: 'verified' as const, verifiedAt: '2026-11-20T02:00:00Z' },
  { id: 'd2', title: '재무제표', status: 'requested' as const, verifiedAt: null },
  { id: 'd3', title: '4대보험 명부', status: 'rejected' as const, verifiedAt: null },
  ...Array.from({ length: 5 }, (_, i) => ({ id: `r${i}`, title: `추가 서류 ${i + 1}`, status: 'requested' as const, verifiedAt: null })),
]
const updates = [
  { id: 'u1', title: '계약서 확인', status: 'published' as const, actionRequired: true, actionLabel: '계약서 서명해 주세요', completedAt: null },
  { id: 'u2', title: '내린 안내', status: 'archived' as const, actionRequired: true, actionLabel: '보이면 안 됨', completedAt: null },
]
const d = buildReportDraft({ record: rec, today, kind: 'progress', period: draftPeriod('2w', rec, today), docs, updates })
const sec = (k: string) => d.sections.find((s) => s.key === k)
const texts = (k: string) => (sec(k)?.lines ?? []).map((l) => l.text)
check('REP-02a 경과 보고 칸 차례 — 지금 진행 중 · 끝낸 일 · 확보한 자금 · 부탁드릴 것 · 다음 계획', d.sections.map((s) => s.key).join(',') === 'now,done,money,ask,next', d.sections.map((s) => s.key))
check('REP-02b 끝낸 일 — 기간 안 업무(11/20) · 확인 끝낸 서류 · 기간 밖 업무 0', texts('done').some((t) => t.startsWith('법인') && t.endsWith('완료')) && sec('done')?.lines.find((l) => l.text.startsWith('법인'))?.date === '2026-11-20' && texts('done').includes('자료 확인 완료: 사업자등록증') && !texts('done').some((t) => t.includes('정책자금')), texts('done'))
check('REP-02c 진행 중 — 이름 + 상태(회신 대기는 고객 말로) · 직원이 적은 다음 단계는 꺼진 내부 글', texts('now').some((t) => t.startsWith('벤처') && t.includes('진행 중')) && texts('now').some((t) => t.includes('대표님 회신을 기다리고')) && sec('now')!.lines.filter((l) => l.internal).every((l) => !l.on && l.text.includes('개인 채무')), sec('now')?.lines)
check('REP-02 SEC-04 수수료 · 메모 글은 어느 줄에도 없음', !JSON.stringify(d).includes('300만원') && !JSON.stringify(d).includes('비밀'))
check('REP-02d 자금 — 한 사업 한 줄 · 입금(확정)과 선정(입금 전)을 글로 나눔 · 합계 줄 0', texts('money').length === 2 && texts('money').some((t) => t.includes('창업도약') && t.includes('입금 확인 3,000만원')) && texts('money').some((t) => t.includes('혁신바우처') && t.includes('선정 2,000만원') && t.includes('아직 입금 전')) && !texts('money').some((t) => /합계|총/.test(t)), texts('money'))
check('REP-02e 부탁드릴 것 — 다시 올릴 것 먼저 · 5개까지 · 내린 안내 0', texts('ask')[0] === '4대보험 명부 다시 올려 주세요' && texts('ask').length === ASK_MAX && !texts('ask').includes('보이면 안 됨'), texts('ask'))
check('REP-02f 다음 계획 — 30일 안만 · 가까운 것부터 · 4개까지 · 업무는 이름만(내부 글 0)', texts('next').length <= NEXT_MAX && texts('next').includes('수출지원 신청 마감') && !texts('next').some((t) => t.includes('먼 공고')) && texts('next').some((t) => t === '벤처인증 (혁신성장유형) 목표일' || t.endsWith('목표일')) && !texts('next').some((t) => t.includes('채무')), texts('next'))
check('REP-02g 요약 한 줄 — 기간 · 건수(내부 글은 세지 않음)', d.summary.startsWith('이번 기간(11/14 ~ 11/27)에 끝낸 일') && d.summary.includes('진행 중 2건') && d.summary.includes('부탁드릴 것이 5건'), d.summary)
// D-972 드린 맞춤 진단서 — 그 기간에 드린 것 가운데 가장 최근 하나가 '끝낸 일' 에(판정 말 · 금액 · 요청 자료 없음) · 기간 밖 · 드린 적 없음은 줄 없음
{
  const given = (at: string, picks: string[]) => ({ id: `g${at}`, at, how: 'kakao' as const, lines: [...picks.map((label, i) => ({ key: `k${i}`, label, tone: 'good', pick: true })), { key: 'x', label: '절세 설계', tone: 'need', pick: false }], requests: ['재무제표'] })
  const recG = { ...rec, diagnosisGiven: [given('2026-11-25T02:00:00.000Z', ['정책자금', '연구소', '고용지원금', '넷째']), given('2026-11-18T02:00:00.000Z', ['정책자금']), given('2026-10-01T02:00:00.000Z', ['옛것'])] }
  const dg = buildReportDraft({ record: recG, today, kind: 'progress', period: draftPeriod('2w', recG, today), docs, updates })
  const gl = (dg.sections.find((s) => s.key === 'done')?.lines ?? []).filter((l) => l.text.startsWith('맞춤 진단서'))
  check("REP-02i(D-972 · D-974) 뽑은 진단서 — 끝낸 일에 한 줄(가장 최근 · 11/25) · 먼저 살펴볼 것 셋까지 · 판정 말 · 요청 자료 · 금액 0 · 꺼 둔 채(인쇄 · 복사만으로 '전달' 이라 내보내지 않는다 — 담당자가 켠다)", gl.length === 1 && gl[0].text === '맞춤 진단서 전달 — 먼저 살펴볼 것: 정책자금 · 연구소 · 고용지원금' && gl[0].date === '2026-11-25' && gl[0].on === false && !/가능성|검토해|재무제표|\d\s*(?:만|억)?\s*원/.test(gl[0].text), gl.map((l) => l.text))
  {
    const pay = draftPayload(dg)
    const doneOn = (dg.sections.find((s) => s.key === 'done')?.lines ?? []).filter((l) => l.on).length
    check("REP-02k(D-974) 꺼 둔 진단서 줄은 발행 글 · 요약의 '끝낸 일 n건' 에 들어가지 않는다 — 켜야 나간다", !JSON.stringify(pay.sections).includes('맞춤 진단서') && dg.summary.includes(`끝낸 일 ${doneOn}건`) && dg.summary === d.summary, { s: dg.summary, d: d.summary })
  }
  check('REP-02j(D-972) 기간 밖에 드린 것만 있으면 줄 없음 · 드린 적 없으면 예전 초안 그대로', !JSON.stringify(buildReportDraft({ record: { ...rec, diagnosisGiven: [given('2026-10-01T02:00:00.000Z', ['옛것'])] }, today, kind: 'progress', period: draftPeriod('2w', rec, today), docs, updates })).includes('맞춤 진단서') && !JSON.stringify(d).includes('맞춤 진단서') && dg.sections.find((s) => s.key === 'done')!.lines.length === d.sections.find((s) => s.key === 'done')!.lines.length + 1)
}
const p = draftPayload(d)
check('REP-02h 발행 모양 — 켠 줄만(내부 글 0) · 빈 칸 빠짐 · 출처는 켠 줄만', !JSON.stringify(p.sections).includes('채무') && p.sections.every((s) => s.items.length > 0) && p.sourceRefs.length === p.lineCount, { n: p.lineCount, r: p.sourceRefs.length })
const sum = buildReportDraft({ record: rec, today, kind: 'consult_summary', period: { from: today, to: today }, docs, updates })
check('REP-02i 상담 요약 — 직원이 채울 빈 칸(이야기 · 정한 일) + 부탁 · 다음 일정', sum.sections.map((s) => s.key).join(',').startsWith('talk,agreed,ask') && sum.sections[0].lines.length === 0)
const empty = buildReportDraft({ record: base(), today, kind: 'progress', period: draftPeriod('2w', base(), today) })
check('REP-02j 기록 없는 업체 — 빈 칸만(없는 성과를 만들지 않음) · 자금 칸 없음', empty.sections.every((s) => s.lines.length === 0) && !empty.sections.some((s) => s.key === 'money') && draftPayload(empty).lineCount === 0)
const notice = reportNoticeText({ who: '김에이 대표님', kindLabel: '경과 보고', title: d.title, url: reportCustomerUrl('https://miraeailab.com/', 'rep-1') })
check('REP-02k 안내 문구 — 보고서 주소(로그인하면 그 보고서) · 금액 · 서류 이름 0', notice.includes('https://miraeailab.com/my-projects/reports/rep-1') && !/만원|재무제표|c1/.test(notice), notice)
const invite = portalInviteText({ who: '김에이 대표님', signupUrl: 'https://miraeailab.com/signup?next=%2Fmy-projects', email: 'a@x.kr' })
check('REP-02l 가입 안내 문구 — 가입 주소 · 그 이메일 · 내부 id 0 · 저절로 연결한다는 말 0', invite.includes('/signup?next=') && invite.includes('a@x.kr') && !invite.includes('c1') && invite.includes('담당자가 회사와 연결'))

// ---------------- 사용 상태 ----------------
const L = (id: string, status: 'active' | 'paused' | 'revoked', linkedAt = '2026-11-01T00:00:00Z') => ({ id, status, linkedAt })
const seen = (m: Record<string, PortalSeen>) => new Map(Object.entries(m))
check('USE-01 연결 0 · 안내 전 = 연결 전 / 안내 뒤 = 가입 안내함', portalUsage({ links: [], homeSeen: seen({}) }, today).state === 'none' && portalUsage({ links: [], homeSeen: seen({}), invitedAt: '2026-11-20' }, today).state === 'invited')
check('USE-02 연결 · 방문 0 = 연결됨(안 오심)', portalUsage({ links: [L('l1', 'active')], homeSeen: seen({}) }, today).state === 'linked_unvisited')
check('USE-03 방문 있음 = 사용 중 · 첫 · 최근 방문 날짜', (() => { const u = portalUsage({ links: [L('l1', 'active')], homeSeen: seen({ l1: { first: '2026-11-21T03:00:00Z', last: '2026-11-27T03:00:00Z' } }) }, today); return u.state === 'active' && u.lastVisit === '2026-11-27' && u.firstVisit === '2026-11-21' })())
check('USE-04 30일 넘게 안 오심', portalUsage({ links: [L('l1', 'active')], homeSeen: seen({ l1: { first: '2026-10-01T00:00:00Z', last: '2026-10-27T00:00:00Z' } }) }, today).state === 'dormant')
check('USE-05 멈춤 · 끊음 — 활성 연결이 없을 때만', portalUsage({ links: [L('l1', 'paused')], homeSeen: seen({}) }, today).state === 'paused' && portalUsage({ links: [L('l1', 'revoked')], homeSeen: seen({}) }, today).state === 'revoked' && portalUsage({ links: [L('l1', 'revoked'), L('l2', 'active')], homeSeen: seen({}) }, today).state === 'linked_unvisited')
check('USE-06 여러 계정 — 가장 최근 방문으로', portalUsage({ links: [L('l1', 'active'), L('l2', 'active')], homeSeen: seen({ l1: { first: '2026-10-01T00:00:00Z', last: '2026-10-02T00:00:00Z' }, l2: { first: '2026-11-25T00:00:00Z', last: '2026-11-26T00:00:00Z' } }) }, today).state === 'active')

// ---------------- 후속 업무 ----------------
const fu = (over: Partial<Parameters<typeof portalFollowUps>[0]> = {}, t = today) =>
  portalFollowUps({ clientId: 'c1', links: [], homeSeen: seen({}), reports: [], reportSeen: new Set(), activeWork: false, ...over }, t)
const rules = (xs: { rule: string }[]) => xs.map((x) => x.rule).join(',')
check('RULE-a 가입 안내 2일 = 0 · 3일 = 1(연결되면 0)', fu({ invitedAt: '2026-11-25' }).length === 0 && rules(fu({ invitedAt: '2026-11-24' })) === 'invite_pending' && fu({ invitedAt: '2026-11-20', links: [L('l1', 'active', '2026-11-26T00:00:00Z')] }).every((x) => x.rule !== 'invite_pending'))
check('RULE-b 연결 3일 · 방문 0 = 첫 방문 없음 · 방문하면 빠짐', rules(fu({ links: [L('l1', 'active', '2026-11-24T00:00:00Z')] })) === 'first_visit' && fu({ links: [L('l1', 'active', '2026-11-24T00:00:00Z')], homeSeen: seen({ l1: { first: '2026-11-26T00:00:00Z', last: '2026-11-26T00:00:00Z' } }) }).length === 0)
const rep = (id: string, publishedAt: string) => ({ id, status: 'published' as const, publishedAt })
const visited = seen({ l1: { first: '2026-11-20T00:00:00Z', last: '2026-11-26T00:00:00Z' } })
check('RULE-c 보고서 3일 안 열어 봄 = 1 · 열어 보면 빠짐 · 2일은 0', rules(fu({ links: [L('l1', 'active')], homeSeen: visited, reports: [rep('r1', '2026-11-24T01:00:00Z')] })) === 'report_unseen' && fu({ links: [L('l1', 'active')], homeSeen: visited, reports: [rep('r1', '2026-11-24T01:00:00Z')], reportSeen: new Set(['r1']) }).length === 0 && fu({ links: [L('l1', 'active')], homeSeen: visited, reports: [rep('r1', '2026-11-25T01:00:00Z')] }).length === 0)
check('RULE-d 새 보고서 = 새 열쇠(지난 것은 그대로 두고 새 주기)', fu({ links: [L('l1', 'active')], homeSeen: visited, reports: [rep('r1', '2026-11-01T00:00:00Z'), rep('r2', '2026-11-23T00:00:00Z')] }).find((x) => x.rule === 'report_unseen')?.key === 'c1:unseen:r2')
check('RULE-e 경과 보고 14일 공백 — 일하는 동안만 · 새 보고서 내면 빠짐', rules(fu({ links: [L('l1', 'active')], homeSeen: visited, reports: [rep('r1', '2026-11-12T00:00:00Z')], reportSeen: new Set(['r1']), activeWork: true })) === 'report_gap' && fu({ links: [L('l1', 'active')], homeSeen: visited, reports: [rep('r1', '2026-11-12T00:00:00Z')], reportSeen: new Set(['r1']), activeWork: false }).length === 0 && fu({ links: [L('l1', 'active')], homeSeen: visited, reports: [rep('r1', '2026-11-12T00:00:00Z'), rep('r2', '2026-11-26T00:00:00Z')], reportSeen: new Set(['r1', 'r2']), activeWork: true }).length === 0)
check('RULE-f 보고서 한 번도 없음 — 연결 14일부터 "아직 보고서가 없어요"', fu({ links: [L('l1', 'active', '2026-11-10T00:00:00Z')], homeSeen: visited, activeWork: true }).some((x) => x.rule === 'report_gap' && x.text.includes('아직 보고서가 없어요') && x.key === 'c1:gap:none'))
check('RULE-g 30일 안 오심 · 열쇠에 마지막 방문일(다시 오면 새 주기)', fu({ links: [L('l1', 'active')], homeSeen: seen({ l1: { first: '2026-10-01T00:00:00Z', last: '2026-10-20T00:00:00Z' } }) }).find((x) => x.rule === 'dormant')?.key === 'c1:dormant:l1:2026-10-20')
check('RULE-h 멈춘 · 끊은 연결은 세지 않음', fu({ links: [L('l1', 'paused', '2026-10-01T00:00:00Z')], reports: [rep('r1', '2026-11-01T00:00:00Z')], activeWork: true }).length === 0)
check('RULE-i 연습 모드(방문 기록 모름) — 방문 · 열람 규칙 건너뜀 · 보고 공백은 셈', rules(fu({ links: [L('l1', 'active', '2026-11-01T00:00:00Z')], reports: [rep('r1', '2026-11-01T00:00:00Z')], activeWork: true, visitsKnown: false })) === 'report_gap')
check('RULE-j 차례 — 안 열어 봄 > 보고 공백 > 첫 방문', rules(fu({ links: [L('l1', 'active', '2026-11-01T00:00:00Z'), L('l2', 'active', '2026-11-01T00:00:00Z')], homeSeen: seen({ l1: { first: '2026-11-02T00:00:00Z', last: '2026-11-26T00:00:00Z' } }), reports: [rep('r1', '2026-11-05T00:00:00Z')], activeWork: true })) === 'report_unseen,report_gap,first_visit')
check('RULE-k 일하는 중인지 — 진행 · 회신 대기만 · 보관한 업체는 아님', hasActiveWork(rec) && !hasActiveWork(base()) && !hasActiveWork({ ...rec, archivedAt: '2026-11-01T00:00:00Z' }))

// ---------------- 꺼짐 알아보기 ----------------
check('OFF-a 함수 없음(PGRST202) · 표 없음(42P01) · 실행 권한 · 표 읽기 권한 거둠(되돌리기) = 꺼짐',
  isGrowthOff({ code: 'PGRST202', message: 'Could not find the function public.portal_publish_report' }) && isGrowthOff({ code: '42P01', message: 'relation "public.portal_reports" does not exist' }) && isGrowthOff({ code: '42501', message: 'permission denied for function portal_preview_report' }) && isGrowthOff({ code: '42501', message: 'permission denied for table portal_reports' }))
check('OFF-b 다른 오류(로그인 만료 · 남의 업체 · 다른 함수 권한)는 꺼짐으로 숨기지 않음',
  !isGrowthOff({ code: 'PGRST301', message: 'JWT expired' }) && !isGrowthOff({ code: '42501', message: 'not allowed' }) && !isGrowthOff({ code: '42501', message: 'permission denied for function staff_find_customer_profile' }))
check('OFF-c 사람 말 — 한국어 글은 그대로 · 권한 · 없음은 정해진 글', growthErrorText({ message: '이미 정정했거나 내린 보고서입니다' }, 'x') === '이미 정정했거나 내린 보고서입니다' && growthErrorText({ code: '42501', message: 'not allowed' }, 'x').includes('권한') && growthErrorText({ code: 'P0002', message: 'not found' }, 'x').includes('찾지 못했어요') && growthErrorText(new Error('TypeError: x'), '기본') === '기본')

// ---------------- D-682 월간 · 연간 보고 · 월말 보고 챙기기 ----------------
const signed = base({ contract: { signedAt: '2026-03-15', kind: '', cashAmount: null, policies: [], note: '' } } as Partial<ClientOpsRecord>)
check('MON-01 이름이 홈페이지와 같음(월간 보고 · 연간 보고)', REPORT_KIND_LABEL.monthly === '월간 보고' && REPORT_KIND_LABEL.annual === '연간 보고')
check('MON-02 종류마다 기간 — 월간: 이번 달 · 지난달 / 연간: 계약일부터 · 최근 12개월 / 경과: 예전 넷', periodsFor('monthly').join() === 'this_month,last_month' && periodsFor('annual').join() === 'contract,last12' && periodsFor('progress').join() === '2w,1m,since_last,year')
check('MON-03 이번 달 = 1일 ~ 오늘 · 지난달 = 전달 1일 ~ 말일(3월 → 2월 28일 · 1월 → 전해 12월)',
  JSON.stringify(draftPeriod('this_month', base(), today)) === JSON.stringify({ from: '2026-11-01', to: today }) &&
  JSON.stringify(draftPeriod('last_month', base(), '2026-03-05')) === JSON.stringify({ from: '2026-02-01', to: '2026-02-28' }) &&
  JSON.stringify(draftPeriod('last_month', base(), '2026-01-03')) === JSON.stringify({ from: '2025-12-01', to: '2025-12-31' }))
check('MON-04 월간 먼저 고를 기간 — 1~7일은 지난달 · 그 뒤는 이번 달', defaultPeriod('monthly', base(), '2026-12-03') === 'last_month' && defaultPeriod('monthly', base(), '2026-12-08') === 'this_month')
check('ANN-01 계약일 = 서명일 · 비면 빈 칸(짐작 0)', contractStart(signed) === '2026-03-15' && contractStart(base()) === '')
check('ANN-02 계약일이 없으면 "계약일부터" 못 고름 · 먼저 고를 기간 = 최근 12개월 · 그래도 부르면 최근 12개월(만든 날로 짐작 0)',
  !periodUsable('contract', base(), today) && defaultPeriod('annual', base(), today) === 'last12' && draftPeriod('contract', base(), today).from === draftPeriod('last12', base(), today).from && draftPeriod('contract', base(), today).from !== '2026-01-05')
check('ANN-03 계약일이 있으면 계약일부터 · 앞날 계약일은 못 고름', periodUsable('contract', signed, today) && draftPeriod('contract', signed, today).from === '2026-03-15' && defaultPeriod('annual', signed, today) === 'contract' && !periodUsable('contract', base({ contract: { signedAt: '2027-01-01', kind: '', cashAmount: null, policies: [], note: '' } } as Partial<ClientOpsRecord>), today))
const yearRec = { ...rec, contract: signed.contract }
const ann = buildReportDraft({ record: yearRec, today, kind: 'annual', period: draftPeriod('contract', yearRec, today), docs, updates, picks: [{ key: 'employment', label: '고용지원금' }, { key: 'lab', label: '기업부설연구소' }, { key: 'policy', label: '정책자금' }, { key: 'x', label: '넷째' }], history: { reports: 5, reportsSeen: 3 } })
const annKeys = ann.sections.map((x) => x.key).join(',')
const annSec = (k: string) => ann.sections.find((x) => x.key === k)
check('ANN-04 연간 칸 차례 — 함께 한 일 · 진행 · 자금 · 함께 한 기록 · 다음 1년 검토 · 남은 것', annKeys === 'done,now,money,record,review,limits', annKeys)
check('ANN-05 함께 한 기록 = 숫자만(보낸 보고서 5편 · 열어 보신 것 3편 · 확인 마친 자료 1개)', (annSec('record')?.lines ?? []).map((l) => l.text).join('|') === '보내 드린 보고서 5편 · 열어 보신 것 3편|확인을 마친 자료 1개', annSec('record')?.lines.map((l) => l.text))
check('ANN-06 다음 1년 검토 — 먼저 제안할 것 3개까지 · 모두 꺼진 채(직원이 켜야 나감) · 금액 0 · 출처 = 판정 열쇠', (annSec('review')?.lines.length ?? 0) === 3 && annSec('review')!.lines.every((l) => !l.on && !/만원|억|원\b/.test(l.text) && l.source?.type === 'insight') && annSec('review')!.lines[0].text.startsWith('고용지원금'))
check('ANN-07 발행 모양 — 꺼진 검토 줄 · 빈 "남은 것" 칸은 안 나감', !JSON.stringify(draftPayload(ann).sections).includes('함께 검토해 볼 만해요') && !draftPayload(ann).sections.some((x) => x.key === 'limits'))
check('ANN-08 제목 · 요약 — 해까지 쓴 기간 · 자금은 건수만(합계 0)', ann.title === '연간 보고 (2026.3/15 ~ 2026.11/27)' && ann.summary.includes('확보한 자금 2건') && !/만원/.test(ann.summary), [ann.title, ann.summary])
// D-1004 곧 넘는 문턱이 있는 검토 줄 — 그 날을 넣은 글 · 여전히 꺼진 채 · 없는 줄은 예전 글 그대로
const annSoon = buildReportDraft({ record: yearRec, today, kind: 'annual', period: draftPeriod('contract', yearRec, today), docs, updates, picks: [{ key: 'policy-funding', label: '정책자금', soon: '2027.2.15 업력 7년이 되기 전에' }, { key: 'lab', label: '기업부설연구소' }, { key: 'x', label: '셋째', soon: '  ' }] })
const soonLines = (annSoon.sections.find((x) => x.key === 'review')?.lines ?? []).map((l) => `${l.on ? 'on' : 'off'}:${l.text}`)
check('ANN-10 D-1004 검토 줄에 곧 넘는 문턱 — "정책자금 — 2027.2.15 업력 7년이 되기 전에 함께 검토해 볼 만해요" · 꺼진 채 · 없거나 빈 글이면 예전 글',
  soonLines.join('|') === 'off:정책자금 — 2027.2.15 업력 7년이 되기 전에 함께 검토해 볼 만해요|off:기업부설연구소 — 함께 검토해 볼 만해요|off:셋째 — 함께 검토해 볼 만해요', soonLines)
check('ANN-09 수수료 · 메모 · 내부 글은 연간에도 0', !JSON.stringify(draftPayload(ann)).includes('300만원') && !JSON.stringify(draftPayload(ann)).includes('채무'))
const mon = buildReportDraft({ record: rec, today: '2026-12-03', kind: 'monthly', period: draftPeriod('last_month', rec, '2026-12-03'), docs, updates })
check('MON-05 지난달 월간 보고 — 이름은 그 달(11월 월간 보고) · 경과 보고와 같은 칸', mon.title === '11월 월간 보고' && mon.sections.map((x) => x.key).join(',').startsWith('now,done') && mon.periodEnd === '2026-11-30', [mon.title, mon.periodEnd])
const mfu = (over: Partial<Parameters<typeof portalFollowUps>[0]> = {}, t = '2026-11-25') =>
  portalFollowUps({ clientId: 'c1', links: [L('l1', 'active', '2026-11-01T00:00:00Z')], homeSeen: seen({ l1: { first: '2026-11-02T00:00:00Z', last: '2026-11-24T00:00:00Z' } }), reports: [rep('r1', '2026-11-20T03:00:00Z')], reportSeen: new Set(['r1']), activeWork: true, contracted: true, ...over }, t)
check('RULE-m1 월말 5일 전 · 이번 달 보고 있음 → 0', !mfu().some((x) => x.rule === 'monthly_review'))
check('RULE-m2 이번 달 보고 없음(지난달 것뿐) · 월말 5일 전 → "11월 보고를 아직 안 보냈어요" · 열쇠에 그 달', mfu({ reports: [rep('r0', '2026-10-30T03:00:00Z')], reportSeen: new Set(['r0']), activeWork: false }).find((x) => x.rule === 'monthly_review')?.key === 'c1:monthly:2026-11')
check('RULE-m3 월말 8일 전이면 아직 0 · 계약 전 고객 0 · 활성 계정 없으면 0',
  !mfu({ reports: [], activeWork: false }, '2026-11-22').some((x) => x.rule === 'monthly_review') && !mfu({ reports: [], activeWork: false, contracted: false }).some((x) => x.rule === 'monthly_review') && !mfu({ reports: [], activeWork: false, links: [L('l1', 'paused')] }).some((x) => x.rule === 'monthly_review'))
check('RULE-m4 보고 공백 줄이 이미 있으면 월말 줄은 안 띄움(같은 일 두 번 0)', (() => { const r = mfu({ reports: [rep('r0', '2026-10-30T03:00:00Z')], reportSeen: new Set(['r0']) }); return r.some((x) => x.rule === 'report_gap') && !r.some((x) => x.rule === 'monthly_review') })())
check('RULE-m5 2월 · 12월 말일 계산(2/23 = 5일 전 → 뜸 · 12/24 = 7일 전 → 0)', mfu({ reports: [], activeWork: false }, '2026-02-23').some((x) => x.rule === 'monthly_review' && x.key.endsWith('2026-02')) && !mfu({ reports: [], activeWork: false }, '2026-12-24').some((x) => x.rule === 'monthly_review'))

// ---------------- D-684 계약 끝나는 날 · 재계약 ----------------
const C = (over: Record<string, unknown> = {}) => ({ signedAt: '2025-12-28', kind: 'cash', cashAmount: 5_000_000, policies: [], note: '', ...over })
const signedRec = (contract: Record<string, unknown>, over: Partial<ClientOpsRecord> = {}) => base({ status: 'active', contract, ...over } as unknown as Partial<ClientOpsRecord>)
check('REN-01 예전 기록(끝나는 날 칸 없음) → "" · 틀린 값도 "" · 재계약 줄 0', base().contract.endsAt === '' && base().contract.termFrom === '' && signedRec(C({ endsAt: '12월쯤' })).contract.endsAt === '' && !careList([signedRec(C())], today).some((i) => i.reason === 'renewal'))
check('REN-02 1년 계약 = 하루 전(2026-01-15 → 2027-01-14) · 2년 · 윤년 2/29 → 평년 2/28 · 틀린 값 ""',
  endAfterYears('2026-01-15', 1) === '2027-01-14' && endAfterYears('2026-01-15', 2) === '2028-01-14' && endAfterYears('2024-02-29', 1) === '2025-02-28' && endAfterYears('2024-03-01', 1) === '2025-02-28' && endAfterYears('', 1) === '' && endAfterYears('2026-01-15', 0) === '',
  [endAfterYears('2024-02-29', 1), endAfterYears('2024-03-01', 1)])
const renAt = (ends: string, t: string) => renewalState({ endsAt: ends }, t)
check('REN-03 30일 창 — 31일 전 0 · 30일 전 뜸 · 7일 전 급함 · 끝난 뒤 30일까지 · 31일 지나면 0',
  !renAt('2026-12-28', '2026-11-27')?.due && renAt('2026-12-27', '2026-11-27')?.due === true && renAt('2026-12-27', '2026-11-27')?.urgent === false &&
  renAt('2026-12-04', '2026-11-27')?.urgent === true && renAt('2026-10-28', '2026-11-27')?.due === true && !renAt('2026-10-27', '2026-11-27')?.due)
const r30 = signedRec(C({ endsAt: '2026-12-20' }))
const items30 = careList([r30], today)
check('REN-04 안부 목록에 재계약 줄 — "계약 끝 12/20(23일 남음) — 성과 보고 드리고 재계약 이야기"', items30.length === 1 && items30[0].reason === 'renewal' && items30[0].text === '계약 끝 12/20(23일 남음) — 성과 보고 드리고 재계약 이야기' && items30[0].urgent === false, items30)
const rAnn = signedRec(C({ signedAt: '2025-12-21', endsAt: '2026-12-20' }))
check('REN-05 1주년(12/21)과 끝나는 날(12/20)이 붙어 있으면 한 줄(재계약) — 1주년 줄을 따로 띄우지 않음', careList([rAnn], today).map((i) => i.reason).join() === 'renewal')
const r2y = signedRec(C({ signedAt: '2025-12-10', endsAt: '2027-12-09' }))
const ann2 = careList([r2y], today)
check('REN-06 2년 계약의 1주년 — 재계약 이야기 빼고 "성과 보고서 드리기"', ann2.length === 1 && ann2[0].reason === 'anniversary' && ann2[0].text.endsWith('— 성과 보고서 드리기'), ann2.map((i) => i.text))
check('REN-07 재계약 줄 [연락했어요] → 7일 뒤 다시(연락 기록) · 그 사이 0 · 7일 뒤 다시 뜸', (() => {
  const it = items30[0]
  const n = withCareContactFor(r30, it, today, '2026-11-27T03:00:00Z')
  return n.care?.lastContactAt === today && n.care?.snoozeUntil === '2026-12-04' && careSnoozeUntil(it, today) === '2026-12-04' && careList([n], '2026-12-03').length === 0 && careList([n], '2026-12-04')[0]?.reason === 'renewal'
})())
check('REN-08 끝나기 3일 남았는데 [다음에] — 7일 뒤(끝난 뒤 30일 안)', careSnoozeUntil(careList([signedRec(C({ endsAt: '2026-11-30' }))], today)[0], today) === '2026-12-04')
const reN = withRenewal(r30, '2027-12-20', today, '2026-11-27T03:00:00Z')
check('REN-09 [재계약했어요] → 새 기간 12/21 ~ 2027-12-20 · 계약일 그대로 · 활동 기록 한 줄 · 오늘 연락 · 목록에서 빠짐',
  reN.contract.endsAt === '2027-12-20' && reN.contract.termFrom === '2026-12-21' && reN.contract.signedAt === '2025-12-28' && reN.activity[0]?.kind === 'contract' && reN.activity[0]?.text === '재계약 — 2026-12-21 ~ 2027-12-20' && reN.care?.lastContactAt === today && careList([reN], today).length === 0,
  [reN.contract, reN.activity[0]])
check('REN-10 같은 재계약을 두 번 눌러도 한 번 · 앞보다 이른 날은 안 바뀜', withRenewal(reN, '2027-12-20', today) === reN && withRenewal(r30, '2026-12-01', today) === r30)
check('REN-11 재계약 먼저 고를 끝 — 지금이 딱 2년이면 2년 · 아니면 1년', renewalYears(C({ signedAt: '2025-01-01', endsAt: '2026-12-31' })) === 2 && renewalDefaultEnd(C({ signedAt: '2025-01-01', endsAt: '2026-12-31' })) === '2028-12-31' && renewalYears(C({ endsAt: '2026-12-20' })) === 1 && renewalDefaultEnd(C({ endsAt: '2026-12-20' })) === '2027-12-20')
const msgRen = careMessage(r30, items30[0], today, '미래에이아이랩 홍길동 대표')
check('REN-12 재계약 문구 — 끝나는 날 · 다음 계약 기간 · 수수료 · 메모 0', msgRen.includes('12/20에 마무리됩니다') && msgRen.includes('다음 계약 기간') && !msgRen.includes('300만원') && !/수수료|성공보수/.test(msgRen), msgRen)
check('REN-13 계약 칸 한 줄 — 60일 밖 "~까지" · 60일 안 남은 날 · 지나면 끝남', contractEndText({ endsAt: '2027-12-20' }, today)?.tone === 'plain' && contractEndText({ endsAt: '2026-12-20' }, today)?.text === '2026-12-20까지 · 23일 남음' && contractEndText({ endsAt: '2026-11-20' }, today)?.tone === 'ended' && contractEndText({ endsAt: '' }, today) === null)
check('REN-14 재계약한 업체의 연간 보고 — 새 기간이 시작되면 그날부터 · 칩 "이번 계약부터" / 미리 재계약해 아직이면 계약일부터(칩 "계약일부터" · 고를 수 있음)',
  contractStart(reN, '2026-12-22') === '2026-12-21' && periodLabelFor('contract', reN, '2026-12-22') === '이번 계약부터' &&
  contractStart(reN, today) === '2025-12-28' && periodLabelFor('contract', reN, today) === '계약일부터' && periodUsable('contract', reN, today) && periodLabelFor('contract', r30, today) === '계약일부터')
check('REN-14b 미리 재계약해도 끝나는 계약의 연간 보고는 챙김 — 지금 계약 끝 = 새 기간 하루 전', currentTermEnd(reN.contract, today) === '2026-12-20' && currentTermEnd(reN.contract, '2026-12-21') === '2027-12-20' && currentTermEnd(r30.contract, today) === '2026-12-20')
const rfu = (over: Partial<Parameters<typeof portalFollowUps>[0]> = {}, t = today) =>
  portalFollowUps({ clientId: 'c1', links: [L('l1', 'active', '2026-10-01T00:00:00Z')], homeSeen: seen({ l1: { first: '2026-10-02T00:00:00Z', last: '2026-11-24T00:00:00Z' } }), reports: [{ ...rep('r0', '2026-10-30T03:00:00Z'), kind: 'progress' as const }], reportSeen: new Set(['r0']), activeWork: true, contracted: true, contractEndsAt: '2026-12-20', ...over }, t)
const fRen = rfu()
check('REN-15 재계약 전 연간 보고 줄 — 끝나는 날 30일 안 · 연간 보고 없음 → 한 줄 · 보고 공백 · 월말 줄은 대신 빠짐',
  fRen.some((x) => x.rule === 'renewal_report' && x.key === 'c1:renewal:2026-12-20' && x.text === '계약 끝 12/20(23일 남음) — 재계약 전에 연간 보고를 보내 보세요') && !fRen.some((x) => x.rule === 'report_gap' || x.rule === 'monthly_review'), fRen)
check('REN-16 끝나는 날 60일 앞부터 낸 연간 보고가 있으면 0 · 그보다 오래된 연간 보고는 안 셈',
  !rfu({ reports: [{ ...rep('ra', '2026-11-01T03:00:00Z'), kind: 'annual' }], reportSeen: new Set(['ra']) }).some((x) => x.rule === 'renewal_report') &&
  rfu({ reports: [{ ...rep('ra', '2026-10-01T03:00:00Z'), kind: 'annual' }], reportSeen: new Set(['ra']) }).some((x) => x.rule === 'renewal_report'))
check('REN-17 계약 전 · 활성 계정 없음 · 끝나는 날 모름 · 31일 앞 → 0 (그때는 예전 줄 그대로)',
  !rfu({ contracted: false }).some((x) => x.rule === 'renewal_report') && !rfu({ links: [L('l1', 'paused')] }).some((x) => x.rule === 'renewal_report') && !rfu({ contractEndsAt: '' }).some((x) => x.rule === 'renewal_report') &&
  !rfu({ contractEndsAt: '2026-12-28' }).some((x) => x.rule === 'renewal_report') && rfu({ contractEndsAt: '2026-12-28' }).some((x) => x.rule === 'report_gap'))
check('REN-18 [열기] 에서 바로 만들 종류 — 월말 → 월간 · 재계약 → 연간 · 보고 공백 → 경과 · 그 밖 탭만', followUpReportKind('monthly_review') === 'monthly' && followUpReportKind('renewal_report') === 'annual' && followUpReportKind('report_gap') === 'progress' && followUpReportKind('first_visit') === null && followUpReportKind('report_unseen') === null)
const closeDraft = { signedAt: '2026-11-27', dueDate: '2026-12-04', kind: 'cash' as const, lines: [{ label: '계약금', amount: 1_000_000 }], agentName: '', agentRatePct: null, monthlyPremium: null, services: [] }
const pre = base({ status: 'prospect' } as Partial<ClientOpsRecord>)
check('REN-19 계약 완료 — 기간 고르면 끝나는 날(1년 = 2027-11-26) · 안 고르면 "" (짐작 0)',
  withContractClose(pre, { ...closeDraft, termYears: 1 }, '2026-11-27T03:00:00Z').contract.endsAt === '2027-11-26' && withContractClose(pre, closeDraft, '2026-11-27T03:00:00Z').contract.endsAt === '')
check('REN-20 이미 끝나는 날이 있는 업체의 추가 계약 — 기간을 안 고르면 그대로', withContractClose(signedRec(C({ endsAt: '2027-03-01' })), closeDraft, '2026-11-27T03:00:00Z').contract.endsAt === '2027-03-01')

// ---------------- D-685 공유한 결과 자료 열람 ----------------
const SINCE = '2026-11-01T00:00:00+00:00'
const sr = (id: string, sharedAt: string, kind: 'document' | 'result' = 'document', linkId = 'l1', title = '벤처인증 확인서'): SharedResultLite => ({ id, kind, linkId, title, sharedAt })
const rsf = (over: Partial<Parameters<typeof portalFollowUps>[0]> = {}, t = today) =>
  portalFollowUps({ clientId: 'c1', links: [L('l1', 'active', '2026-10-01T00:00:00Z')], homeSeen: seen({ l1: { first: '2026-10-02T00:00:00Z', last: '2026-11-26T00:00:00Z' } }), reports: [], reportSeen: new Set(), activeWork: false, contracted: false, resultsSince: SINCE, resultSeen: new Set(), ...over }, t)
const resOf = (x: ReturnType<typeof portalFollowUps>) => x.filter((f) => f.rule === 'result_unseen')
check('RES-01 6일째 0 · 7일째 한 줄("공유한 \'…\' 을 7일째 안 열어 보셨어요") · 열쇠에 그 자료',
  RESULT_UNSEEN_DAYS === 7 && resOf(rsf({ results: [sr('d1', '2026-11-21T03:00:00Z')] })).length === 0 &&
  (() => { const r = resOf(rsf({ results: [sr('d1', '2026-11-20T03:00:00Z')] })); return r.length === 1 && r[0].key === 'c1:result:d1' && r[0].text === "공유한 '벤처인증 확인서' 을 7일째 안 열어 보셨어요 — 안내 문구를 다시 보내 보세요" && r[0].days === 7 })(),
  rsf({ results: [sr('d1', '2026-11-20T03:00:00Z')] }))
check('RES-02 여럿이면 한 업체 한 줄 — 개수 · 가장 오래된 날 수', (() => { const r = resOf(rsf({ results: [sr('d1', '2026-11-20T03:00:00Z'), sr('u1', '2026-11-10T03:00:00Z', 'result', 'l1', '결과 안내')] })); return r.length === 1 && r[0].text === '공유한 결과 자료 2개를 안 열어 보셨어요(17일째) — 안내 문구를 다시 보내 보세요' && r[0].key === 'c1:result:u1' })())
check('RES-03 누구라도 열어 보면 그 자료는 빠짐(나머지만)', (() => { const r = resOf(rsf({ results: [sr('d1', '2026-11-20T03:00:00Z'), sr('u1', '2026-11-10T03:00:00Z', 'result')], resultSeen: new Set(['u1']) })); return r.length === 1 && r[0].key === 'c1:result:d1' })() && resOf(rsf({ results: [sr('d1', '2026-11-20T03:00:00Z')], resultSeen: new Set(['d1']) })).length === 0)
check('RES-04 기록을 남기기 전에 공유한 자료는 안 셈(모른다) · since 와 같은 때는 셈', resOf(rsf({ results: [sr('d0', '2026-10-31T23:59:59Z')] })).length === 0 && resOf(rsf({ results: [sr('d0', '2026-11-01T00:00:00Z')] })).length === 1)
check('RES-05 멈춘 · 끊은 연결에 공유한 것 0 · 다른 연결(활성)에 공유한 것은 셈', resOf(rsf({ links: [L('l1', 'paused')], results: [sr('d1', '2026-11-10T03:00:00Z')] })).length === 0 &&
  resOf(rsf({ links: [L('l1', 'revoked'), L('l2', 'active')], homeSeen: seen({ l2: { first: '2026-10-02T00:00:00Z', last: '2026-11-26T00:00:00Z' } }), results: [sr('d1', '2026-11-10T03:00:00Z', 'document', 'l1'), sr('d2', '2026-11-10T03:00:00Z', 'document', 'l2')] })).map((f) => f.key).join() === 'c1:result:d2')
check('RES-06 0034 없음(since 없음) · 연습 모드(방문 모름) · 결과 자료 없음 → 0', resOf(rsf({ resultsSince: null, results: [sr('d1', '2026-11-10T03:00:00Z')] })).length === 0 && resOf(rsf({ visitsKnown: false, results: [sr('d1', '2026-11-10T03:00:00Z')] })).length === 0 && resOf(rsf({ results: [] })).length === 0)
check('RES-07 시각 글자 모양이 달라도(Z · +00:00 · 소수점) 같은 때로 견줌', resOf(rsf({ resultsSince: '2026-11-01T00:00:00.000000+00:00', results: [sr('d1', '2026-11-01T00:00:00Z')] })).length === 1 && resOf(rsf({ resultsSince: '2026-11-01T09:00:00+09:00', results: [sr('d1', '2026-10-31T23:59:00Z')] })).length === 0)
check('RES-08 긴 제목은 18자에서 … · 차례는 보고서 안 열어 봄 다음', (() => {
  const r = rsf({ results: [sr('d1', '2026-11-10T03:00:00Z', 'document', 'l1', '2026년 하반기 기업부설연구소 설립 신고 결과 안내서')], reports: [rep('r1', '2026-11-20T03:00:00Z')], reportSeen: new Set() })
  return r[0].rule === 'report_unseen' && r[1].rule === 'result_unseen' && r[1].text.includes("'2026년 하반기 기업부설연구소…'")
})())
check('RES-09 [열기] 는 탭만(보고서 창 아님)', followUpReportKind('result_unseen') === null)

// ---------------- D-976 답을 기다리는 고객 문의 ----------------
const ask = (id: string, createdAt: string, linkId = 'l1', title = '보고서 문의 · 11월 경과 보고'): OpenRequestLite => ({ id, linkId, title, createdAt })
const askOfRule = (x: ReturnType<typeof portalFollowUps>) => x.filter((f) => f.rule === 'request_open')
check('ASK-01 온 날은 0(상담신청함이 알린다) · 다음 날부터 한 줄 — 제목 · 날 수 · 열쇠 · [열기] 가 갈 문의 id',
  REQUEST_WAIT_DAYS === 1 && askOfRule(rsf({ openRequests: [ask('q1', '2026-11-27T01:00:00Z')] })).length === 0 &&
  (() => { const r = askOfRule(rsf({ openRequests: [ask('q1', '2026-11-26T01:00:00Z')] })); return r.length === 1 && r[0].key === 'c1:request:q1' && r[0].ref === 'q1' && r[0].days === 1 && r[0].text === "문의 '보고서 문의 · 11월 경과 보고' 1일째 답 전 — 답변해 주세요" })(),
  rsf({ openRequests: [ask('q1', '2026-11-26T01:00:00Z')] }))
check('ASK-02 여럿이면 한 업체 한 줄 — 건수 · 가장 오래 기다린 날 수 · 그 문의로 열림', (() => { const r = askOfRule(rsf({ openRequests: [ask('q2', '2026-11-25T01:00:00Z'), ask('q1', '2026-11-20T01:00:00Z'), ask('q3', '2026-11-27T01:00:00Z')] })); return r.length === 1 && r[0].text === '문의 2건 답 전(가장 오래된 것 7일째) — 답변해 주세요' && r[0].ref === 'q1' && r[0].key === 'c1:request:q1' })())
check('ASK-03 멈춘 · 끊은 연결이 보낸 문의는 안 셈 · 다른 활성 연결 것은 셈(둘째 계정)', askOfRule(rsf({ links: [L('l1', 'paused')], openRequests: [ask('q1', '2026-11-20T01:00:00Z')] })).length === 0 &&
  askOfRule(rsf({ links: [L('l1', 'revoked'), L('l2', 'active')], homeSeen: seen({ l2: { first: '2026-10-02T00:00:00Z', last: '2026-11-26T00:00:00Z' } }), openRequests: [ask('q1', '2026-11-20T01:00:00Z', 'l1'), ask('q2', '2026-11-22T01:00:00Z', 'l2')] })).map((f) => f.ref).join() === 'q2')
check('ASK-04 못 읽음(없음) · 빈 목록 → 0 · 다른 줄은 그대로', askOfRule(rsf({})).length === 0 && askOfRule(rsf({ openRequests: [] })).length === 0 &&
  rules(rsf({ reports: [rep('r1', '2026-11-20T03:00:00Z')], reportSeen: new Set() })) === 'report_unseen')
check('ASK-05 차례 — 답을 기다리는 문의가 보고서 안 열어 봄 · 결과 자료보다 먼저', (() => {
  const r = rsf({ openRequests: [ask('q1', '2026-11-25T01:00:00Z')], reports: [rep('r1', '2026-11-20T03:00:00Z')], reportSeen: new Set(), results: [sr('d1', '2026-11-10T03:00:00Z')] })
  return rules(r) === 'request_open,report_unseen,result_unseen'
})())
check('ASK-06 연습 모드(방문 모름)에서도 문의는 셈 — 문의는 방문 기록이 아니다 · 긴 제목은 18자에서 … · 빈 제목이면 따옴표 없이',
  askOfRule(rsf({ visitsKnown: false, openRequests: [ask('q1', '2026-11-25T01:00:00Z')] })).length === 1 &&
  askOfRule(rsf({ openRequests: [ask('q1', '2026-11-25T01:00:00Z', 'l1', '지난주에 보낸 서류가 잘 들어갔는지와 다음 단계가 궁금합니다')] }))[0].text.includes("'지난주에 보낸 서류가 잘 들어갔는…'") &&
  askOfRule(rsf({ openRequests: [ask('q1', '2026-11-25T01:00:00Z', 'l1', '  ')] }))[0].text === '문의 2일째 답 전 — 답변해 주세요')
check('ASK-07 [열기] 는 보고서 창이 아니다 · 날짜를 못 읽는 문의는 건너뜀', followUpReportKind('request_open') === null && askOfRule(rsf({ openRequests: [ask('q1', '')] })).length === 0)

// ---------------- D-977 고객 화면으로 주고받는 서류 · 부탁한 조치 ----------------
const pd = (id: string, status: PendingDocLite['status'], at: string, over: Partial<PendingDocLite> = {}): PendingDocLite =>
  ({ id, linkId: 'l1', title: '사업자등록증', status, requestedAt: status === 'uploaded' ? '2026-11-01T01:00:00Z' : at, uploadedAt: status === 'uploaded' ? at : null, updatedAt: at, ...over })
const pa = (id: string, dueDate: string, over: Partial<PendingActionLite> = {}): PendingActionLite => ({ id, linkId: 'l1', label: '참여 신청서 서명', title: '서명 요청', dueDate, ...over })
const ofRule = (x: ReturnType<typeof portalFollowUps>, rule: string) => x.filter((f) => f.rule === rule)
check('DOC-01 올린 서류 — 올린 날은 0(상담신청함이 알린다) · 다음 날부터 한 줄(이름 · 날 수 · 열쇠 · [열기] 가 갈 서류 id)',
  DOC_REVIEW_WAIT_DAYS === 1 && ofRule(rsf({ pendingDocs: [pd('d1', 'uploaded', '2026-11-27T01:00:00Z')] }), 'doc_review').length === 0 &&
  (() => { const r = ofRule(rsf({ pendingDocs: [pd('d1', 'uploaded', '2026-11-25T01:00:00Z')] }), 'doc_review'); return r.length === 1 && r[0].key === 'c1:docreview:d1' && r[0].ref === 'd1' && r[0].days === 2 && r[0].text === "올린 서류 '사업자등록증' 2일째 확인 전 — 확인해 주세요" })(),
  rsf({ pendingDocs: [pd('d1', 'uploaded', '2026-11-25T01:00:00Z')] }))
check('DOC-02 올린 서류 여럿이면 한 줄 — 개수는 확인 전 전부(오늘 올린 것도 — 실제 확인할 수) · 가장 오래된 날 수 · 오늘 올린 것만 있으면 0 · 멈춘 · 끊은 연결이 올린 것도 센다(고객은 이미 올렸다)',
  (() => { const r = ofRule(rsf({ pendingDocs: [pd('d2', 'uploaded', '2026-11-26T01:00:00Z'), pd('d1', 'uploaded', '2026-11-20T01:00:00Z'), pd('d3', 'uploaded', '2026-11-27T01:00:00Z')] }), 'doc_review'); return r.length === 1 && r[0].text === '올린 서류 3개 확인 전(가장 오래된 것 7일째) — 확인해 주세요' && r[0].ref === 'd1' })() &&
  ofRule(rsf({ pendingDocs: [pd('d3', 'uploaded', '2026-11-27T01:00:00Z'), pd('d4', 'uploaded', '2026-11-27T02:00:00Z')] }), 'doc_review').length === 0 &&
  ofRule(rsf({ links: [L('l1', 'revoked')], pendingDocs: [pd('d1', 'uploaded', '2026-11-20T01:00:00Z')] }), 'doc_review').length === 1 && ofRule(rsf({ links: [L('l1', 'paused')], pendingDocs: [pd('d1', 'uploaded', '2026-11-20T01:00:00Z')] }), 'doc_review').length === 1)
check('DOC-03 요청한 서류 — 2일째 0 · 3일째 한 줄(카톡 서류 요청과 같은 3일) · 다시 요청한 서류는 다시 요청한 날부터',
  DOC_UPLOAD_WAIT_DAYS === 3 && ofRule(rsf({ pendingDocs: [pd('d1', 'requested', '2026-11-25T01:00:00Z')] }), 'doc_waiting').length === 0 &&
  (() => { const r = ofRule(rsf({ pendingDocs: [pd('d1', 'requested', '2026-11-24T01:00:00Z')] }), 'doc_waiting'); return r.length === 1 && r[0].key === 'c1:docwait:d1' && r[0].ref === 'd1' && r[0].text === "요청한 서류 '사업자등록증' 3일째 안 올리셨어요 — 안내 문구를 다시 보내 보세요" })() &&
  ofRule(rsf({ pendingDocs: [pd('d1', 'rejected', '2026-11-26T01:00:00Z', { requestedAt: '2026-11-01T01:00:00Z' })] }), 'doc_waiting').length === 0 &&
  ofRule(rsf({ pendingDocs: [pd('d1', 'rejected', '2026-11-22T01:00:00Z', { requestedAt: '2026-11-01T01:00:00Z' })] }), 'doc_waiting')[0]?.days === 5)
check('DOC-04 요청한 서류 여럿이면 한 줄 · 멈춘 · 끊은 연결에 요청한 것은 안 셈(고객이 올릴 수 없다) · 긴 이름은 18자에서 …',
  ofRule(rsf({ pendingDocs: [pd('d1', 'requested', '2026-11-20T01:00:00Z'), pd('d2', 'rejected', '2026-11-22T01:00:00Z')] }), 'doc_waiting')[0]?.text === '요청한 서류 2개를 안 올리셨어요(가장 오래된 것 7일째) — 안내 문구를 다시 보내 보세요' &&
  ofRule(rsf({ links: [L('l1', 'paused')], pendingDocs: [pd('d1', 'requested', '2026-11-20T01:00:00Z')] }), 'doc_waiting').length === 0 &&
  ofRule(rsf({ links: [L('l1', 'revoked'), L('l2', 'active')], homeSeen: seen({ l2: { first: '2026-10-02T00:00:00Z', last: '2026-11-26T00:00:00Z' } }), pendingDocs: [pd('d1', 'requested', '2026-11-20T01:00:00Z'), pd('d2', 'requested', '2026-11-20T01:00:00Z', { linkId: 'l2' })] }), 'doc_waiting').map((f) => f.ref).join() === 'd2' &&
  ofRule(rsf({ pendingDocs: [pd('d1', 'requested', '2026-11-20T01:00:00Z', { title: '2025년 귀속 법인세 과세표준 및 세액신고서 전체' })] }), 'doc_waiting')[0].text.includes("'2025년 귀속 법인세 과세표준…'"))
check('DOC-05 부탁한 일 — 기한 당일 0 · 하루 지나면 한 줄(단추 글 · 기한 · 지난 날 수) · 기한을 안 적은 부탁은 안 알림 · 여럿이면 한 줄',
  ofRule(rsf({ pendingActions: [pa('u1', '2026-11-27')] }), 'action_overdue').length === 0 &&
  (() => { const r = ofRule(rsf({ pendingActions: [pa('u1', '2026-11-25')] }), 'action_overdue'); return r.length === 1 && r[0].key === 'c1:action:u1' && r[0].days === 2 && r[0].text === "부탁한 일 '참여 신청서 서명' 기한(11/25)이 2일 지났어요 — 다시 안내해 보세요" })() &&
  ofRule(rsf({ pendingActions: [pa('u1', '')] }), 'action_overdue').length === 0 &&
  ofRule(rsf({ pendingActions: [pa('u1', '2026-11-25'), pa('u2', '2026-11-17', { label: '' })] }), 'action_overdue')[0]?.text === '부탁한 일 2건의 기한이 지났어요(가장 오래된 것 10일) — 다시 안내해 보세요' &&
  ofRule(rsf({ links: [L('l1', 'paused')], pendingActions: [pa('u1', '2026-11-20')] }), 'action_overdue').length === 0 &&
  ofRule(rsf({ pendingActions: [pa('u1', '2026-11-25', { label: '' })] }), 'action_overdue')[0].text.includes("'서명 요청'"))
check('DOC-06 차례 — 문의 → 올린 서류(고객이 기다림) → 안 올린 서류 → 기한 지난 부탁 → 보고서 안 열어 봄 · [열기] 는 보고서 창이 아니다 · 못 읽음(없음)이면 0 · 다른 줄 그대로', (() => {
  const r = rsf({ openRequests: [ask('q1', '2026-11-25T01:00:00Z')], pendingDocs: [pd('d1', 'uploaded', '2026-11-25T01:00:00Z'), pd('d2', 'requested', '2026-11-20T01:00:00Z')], pendingActions: [pa('u1', '2026-11-20')], reports: [rep('r1', '2026-11-20T03:00:00Z')], reportSeen: new Set() })
  return rules(r) === 'request_open,doc_review,doc_waiting,action_overdue,report_unseen'
})() && followUpReportKind('doc_review') === null && followUpReportKind('doc_waiting') === null && followUpReportKind('action_overdue') === null &&
  rules(rsf({ reports: [rep('r1', '2026-11-20T03:00:00Z')], reportSeen: new Set() })) === 'report_unseen' && rsf({ pendingDocs: [], pendingActions: [] }).length === 0)
check('DOC-07 연습 모드(방문 모름)에서도 서류 · 부탁은 셈 · 확인 완료된 서류는 목록에 없으니 0 · 날짜를 못 읽으면 건너뜀',
  ofRule(rsf({ visitsKnown: false, pendingDocs: [pd('d1', 'uploaded', '2026-11-25T01:00:00Z'), pd('d2', 'requested', '2026-11-20T01:00:00Z')] }), 'doc_review').length === 1 &&
  ofRule(rsf({ visitsKnown: false, pendingDocs: [pd('d2', 'requested', '2026-11-20T01:00:00Z')] }), 'doc_waiting').length === 1 &&
  rsf({ pendingDocs: [pd('d1', 'uploaded', '', { uploadedAt: null }), pd('d2', 'requested', '', { requestedAt: null })] }).length === 0)
check("DOC-08 안 올린 서류 안내 문구 — 아는 것만('못 받았다' 가 아니라 '고객 전용 페이지에 아직 올라오지 않아') · 서류 이름 · 주소 · 해야 할 일 · 조사 맞춤(겹조사 0) · 여럿이면 목록 · 금액 0", (() => {
  const one = portalDocNudgeText({ who: '김한솔 대표님', titles: ['사업자등록증'], url: 'https://example.test/my-projects' })
  const two = portalDocNudgeText({ who: '김한솔 대표님', titles: ['사업자등록증', ' 재무제표 '], url: 'https://example.test/my-projects' })
  return one.includes("'사업자등록증'이 고객 전용 페이지에 아직 올라오지 않아") && !one.includes('받지 못') && !/을\(를\)|을\/를|이\(가\)|이\/가/.test(one) && one.includes('https://example.test/my-projects') && one.includes("'해야 할 일'") && one.startsWith('안녕하세요, 김한솔 대표님.') &&
    portalDocNudgeText({ who: 'x', titles: ['주주명부'], url: 'u' }).includes("'주주명부'가 고객 전용 페이지에") &&
    two.includes('서류 2가지가 고객 전용 페이지에 아직') && !two.includes('받지 못') && two.includes('· 사업자등록증') && two.includes('· 재무제표') && !/\d\s*(?:만|억)?\s*원/.test(two)
})())
const heldBiz = new Map([['businessRegistration', '사업자등록증']])
check("DOC-09 서류함에 쓸 수 있는 서류가 있는 요청은 안 셈(카톡 · 올리기 링크로 이미 받음) · 다른 종류 · 종류를 모르는 요청 · **종류는 같아도 이름을 바꿔 적은 요청**('사업자등록증' 종류로 '2025년 재무제표')은 셈 · 올린 서류 확인에는 영향 없음",
  ofRule(rsf({ pendingDocs: [pd('d1', 'requested', '2026-11-20T01:00:00Z', { documentType: 'businessRegistration' })], heldDocTypes: heldBiz }), 'doc_waiting').length === 0 &&
  ofRule(rsf({ pendingDocs: [pd('d1', 'requested', '2026-11-20T01:00:00Z', { documentType: 'corporateRegistry' })], heldDocTypes: heldBiz }), 'doc_waiting').length === 1 &&
  ofRule(rsf({ pendingDocs: [pd('d1', 'requested', '2026-11-20T01:00:00Z')], heldDocTypes: heldBiz }), 'doc_waiting').length === 1 &&
  ofRule(rsf({ pendingDocs: [pd('d1', 'requested', '2026-11-20T01:00:00Z', { documentType: 'businessRegistration', title: '2025년 재무제표' })], heldDocTypes: heldBiz }), 'doc_waiting').length === 1 &&
  ofRule(rsf({ pendingDocs: [pd('d1', 'requested', '2026-11-20T01:00:00Z', { documentType: 'businessRegistration' }), pd('d2', 'requested', '2026-11-22T01:00:00Z', { documentType: 'corporateRegistry' })], heldDocTypes: heldBiz }), 'doc_waiting')[0]?.text === "요청한 서류 '사업자등록증' 5일째 안 올리셨어요 — 안내 문구를 다시 보내 보세요" &&
  ofRule(rsf({ pendingDocs: [pd('d1', 'uploaded', '2026-11-20T01:00:00Z', { documentType: 'businessRegistration' })], heldDocTypes: heldBiz }), 'doc_review').length === 1)
check('DOC-10 요청한 서류 — 30일 넘은 것만 남으면 오늘 줄에서는 내림(거둘 길이 없는 요청이 끝없이 뜨지 않게) · 그 안의 것이 있으면 줄 · 개수는 안 올린 것 전부(오늘 요청한 것도 — 안내 문구가 적는 수) · 가장 오래된 날 수',
  DOC_UPLOAD_MAX_DAYS === 30 && ofRule(rsf({ pendingDocs: [pd('d1', 'requested', '2026-10-28T01:00:00Z')] }), 'doc_waiting').length === 1 &&
  ofRule(rsf({ pendingDocs: [pd('d1', 'requested', '2026-10-27T01:00:00Z')] }), 'doc_waiting').length === 0 &&
  (() => { const r = ofRule(rsf({ pendingDocs: [pd('d1', 'requested', '2026-10-01T01:00:00Z'), pd('d2', 'requested', '2026-11-22T01:00:00Z'), pd('d3', 'requested', '2026-11-27T01:00:00Z')] }), 'doc_waiting'); return r.length === 1 && r[0].ref === 'd2' && r[0].key === 'c1:docwait:d2' && r[0].text === '요청한 서류 3개를 안 올리셨어요(가장 오래된 것 57일째) — 안내 문구를 다시 보내 보세요' })())
check('DOC-11 서류함에 쓸 수 있는 서류 — 받았고 유효한 칸만(안 받음 · 만료 · 곧 만료는 빠짐 — 새로 받으려고 요청한 서류는 계속 챙긴다) · 기다리는 서류 고르기는 오늘 줄과 탭이 같은 함수', (() => {
  const base = normalizeClientOps({ id: 'h1', companyName: '한빛' })
  const rec = {
    ...base,
    documents: {
      ...base.documents,
      businessRegistration: { ...base.documents.businessRegistration, received: true },
      // 법인등기부등본은 발급 뒤 3개월 — 작년 것은 만료 · 한 달 전 것은 유효
      corporateRegistry: { ...base.documents.corporateRegistry, received: true, issuedAt: '2025-11-01' },
    },
  }
  const held = heldDocTypes(rec, today)
  const fresh = heldDocTypes({ ...rec, documents: { ...rec.documents, corporateRegistry: { ...rec.documents.corporateRegistry, issuedAt: '2026-11-01' } } }, today)
  const docs = [
    { id: 'a', linkId: 'l1', status: 'requested' as const, documentType: 'businessRegistration', title: '사업자등록증' },
    { id: 'b', linkId: 'l1', status: 'rejected' as const, documentType: 'corporateRegistry', title: '법인등기부등본' },
    { id: 'c', linkId: 'l2', status: 'requested' as const, documentType: 'other', title: '그 밖의 서류' },
    { id: 'd', linkId: 'l1', status: 'uploaded' as const, documentType: 'other', title: '올린 서류' },
  ]
  return held.get('businessRegistration') === '사업자등록증' && !held.has('corporateRegistry') && fresh.get('corporateRegistry') === '법인등기부등본' && !held.has('financialStatements') &&
    isHeldDoc({ documentType: 'businessRegistration', title: ' 사업자등록증 ' }, held) && !isHeldDoc({ documentType: 'businessRegistration', title: '사업자등록증 사본(최근 발급분)' }, held) && !isHeldDoc({ title: '사업자등록증' }, held) &&
    waitingPortalDocs(docs, new Set(['l1']), held).map((d) => d.id).join() === 'b' && waitingPortalDocs(docs, new Set(['l1', 'l2'])).map((d) => d.id).join() === 'a,b,c'
})())

// ---------------- D-686 고객 화면 '새 결과 자료' ----------------
const NR = [sr('d1', '2026-11-20T03:00:00Z', 'document', 'l1'), sr('u1', '2026-11-21T03:00:00Z', 'result', 'l1'), sr('d0', '2026-10-20T03:00:00Z', 'document', 'l1'), sr('d2', '2026-11-22T03:00:00Z', 'document', 'l2')]
check('NEW-01 그 계정 연결에 공유 · 기록 시작 뒤 · 아직 안 연 것만(기록 전 공유 · 다른 연결 빼고)', [...newResultIds(NR, [], 'l1', SINCE)].sort().join() === 'd1,u1')
check('NEW-02 그 계정이 연 것은 빠짐 · 다른 계정(l2)이 연 것은 안 셈 · 종류가 엇갈린 기록은 안 셈',
  [...newResultIds(NR, [{ linkId: 'l1', itemKind: 'document', itemId: 'd1' }, { linkId: 'l2', itemKind: 'result', itemId: 'u1' }, { linkId: 'l1', itemKind: 'document', itemId: 'u1' }], 'l1', SINCE)].join() === 'u1')
check('NEW-03 0034 없음(since 없음) · 연결 없음 → 0', newResultIds(NR, [], 'l1', null).size === 0 && newResultIds(NR, [], '', SINCE).size === 0)

// ---------------- D-689 담당자가 고른 추천 ----------------
const gm = (id: string, verdict: GrantMatch['verdict'], over: { open?: boolean; okLabels?: string[]; unknown?: number; applyEnd?: string; kind?: 'date' | 'always' | 'first_come'; url?: string; title?: string } = {}): GrantMatch =>
  ({
    notice: { id, title: over.title ?? `공고 ${id}`, applyEnd: over.applyEnd ?? '2027-01-15', deadlineKind: over.kind ?? 'date', url: over.url ?? 'https://www.bizinfo.go.kr/n/' + id, amountText: '최대 5천만원' },
    verdict,
    reasons: (over.okLabels ?? ['지역', '업력', '업종', '규모']).map((label) => ({ key: label, label, state: 'ok', text: '' })),
    unknownCount: over.unknown ?? 0,
    deadline: { state: 'later', days: 30, label: 'D-30', urgent: false, open: over.open ?? true },
  }) as unknown as GrantMatch
const gc = grantCandidates([gm('a', 'fit'), gm('b', 'check', { unknown: 2 }), gm('c', 'general'), gm('d', 'no'), gm('e', 'fit', { open: false }), gm('f', 'fit', { kind: 'always', url: 'javascript:alert(1)', okLabels: [] })], new Set(['grant:b']))
check('REC-01 공고 후보 — 맞음 · 확인 필요만 · 닫힌 것 0 · 일반 · 안 맞음 0', gc.map((c) => c.sourceRef.id).join() === 'a,b,f', gc.map((c) => c.sourceRef.id))
check('REC-02 근거 한 줄 — 맞음: 조건 셋까지 · 확인 필요: 조건 수 · 조건 없으면 기본 말 · 금액 글(최대 5천만원) 0',
  gc[0].reason === '지역 · 업력 · 업종 조건이 맞아요' && gc[1].reason === '확인할 조건이 2가지 있어요 — 함께 확인해 봐요' && gc[2].reason === '회사 조건에 맞는 공고예요' && gc.every((c) => !/만원|억|원\b/.test(`${c.title} ${c.reason}`)), gc.map((c) => c.reason))
check('REC-03 마감 = 날짜 마감만 · 주소 = http(s) 만 · 이미 올린 것 표시', gc[0].deadline === '2027-01-15' && gc[2].deadline === null && gc[0].linkUrl === 'https://www.bizinfo.go.kr/n/a' && gc[2].linkUrl === null && gc[1].shown && !gc[0].shown && refKey(gc[1].sourceRef) === 'grant:b')
check('REC-04 공고 후보 5개까지 · 긴 제목 80자에서 …', grantCandidates(Array.from({ length: 8 }, (_, i) => gm(`g${i}`, 'fit')), new Set()).length === 5 &&
  (() => { const t = grantCandidates([gm('long', 'fit', { title: '가'.repeat(120) })], new Set())[0].title; return t.length === 80 && t.endsWith('…') })())
const tc = taskCandidates([{ key: 'employment', label: '고용지원금' }, { key: 'labcare', label: '기업부설연구소' }, { key: 'tax', label: '절세 설계' }, { key: 'x', label: '넷째' }], new Set(['insight:labcare']))
check("REC-05 먼저 제안할 것 후보 — 셋까지 · 다음 과제 · '… 검토' 제목(이미 '검토' 로 끝나면 그대로) · 금액 0 · 이미 올린 것 표시", tc.length === 3 && tc[0].title === '고용지원금 검토' && tc[2].title === '절세 설계 검토' && taskCandidates([{ key: 'k', label: '법인전환 검토' }], new Set())[0].title === '법인전환 검토' && tc.every((c) => c.kind === 'task' && !/\d/.test(c.reason)) && tc[1].shown && !tc[0].shown && tc[0].sourceRef.type === 'insight')
check('REC-06 금액 · 점수 짚기 — 5천만원 · 최대 3 · 80% · 90점 · 1.2억 / 아닌 것: 2027 · 직원 10명 · 1/15',
  ['최대 5천만원 지원', '최대 3', '80% 지원', '평가 90점', '1.2억 융자'].every((t) => amountIn(t) !== null) && ['2027 스마트공장', '직원 10명 이상', '1/15 마감', '연구 인력 2명이면'].every((t) => amountIn(t) === null))
check('REC-07 올리기 전 확인 — 빈 제목 · 금액 · 이상한 주소 막힘 · 바른 것 통과',
  recoInputProblem({ title: ' ', reason: '', linkUrl: '' }) === '제목을 적어 주세요.' && (recoInputProblem({ title: '스마트공장', reason: '최대 5천만원', linkUrl: '' }) ?? '').includes('금액') &&
  recoInputProblem({ title: '스마트공장', reason: '', linkUrl: 'javascript:x' }) === '주소는 http:// 나 https:// 로 시작해야 해요.' && recoInputProblem({ title: '스마트공장', reason: '지역 조건이 맞아요', linkUrl: 'https://a.kr/x' }) === null &&
  cleanLink(' https://a.kr/x ') === 'https://a.kr/x' && cleanLink('https://a.kr/x y') === null && RECO_LIMIT === 3)
check('REC-08 마감 글 — 지남 · 오늘 · 7일 안 · 그 뒤 · 없음', recoDeadlineText('2026-11-20', today) === '마감' && recoDeadlineText(today, today) === '오늘 마감' && recoDeadlineText('2026-12-01', today) === '12/1 마감 · 4일 남음' && recoDeadlineText('2027-01-15', today) === '1/15 마감' && recoDeadlineText(null, today) === '')
const RC = [{ id: 'r1', title: '2027 스마트공장 지원', status: 'shown' as const }, { id: 'r2', title: '기업부설연구소', status: 'shown' as const }, { id: 'r3', title: '내린 것', status: 'withdrawn' as const }]
const IN = [{ recId: 'r1', interestedAt: '2026-11-25T02:00:00Z' }, { recId: 'r3', interestedAt: '2026-11-26T02:00:00Z' }]
check('REC-09 관심 후속 — 올라와 있는 추천만 · 한 줄 · 날 수 · 연락한 날 뒤만',
  (() => { const f = recoInterestFollowUps({ clientId: 'c1', recos: RC, interests: IN }, today); return f.length === 1 && f[0].rule === 'reco_interest' && f[0].text === "'2027 스마트공장 지원' 추천에 관심 있다고 하셨어요 — 연락드려 주세요" && f[0].days === 2 && f[0].key === 'c1:reco:2026-11-25T02:00:00Z' })() &&
  recoInterestFollowUps({ clientId: 'c1', recos: RC, interests: IN, lastContactAt: '2026-11-25' }, today).length === 0 &&
  recoInterestFollowUps({ clientId: 'c1', recos: RC, interests: IN, lastContactAt: '2026-11-24' }, today).length === 1)
check('REC-10 여럿이면 한 업체 한 줄(추천 n개) · 같은 추천 두 계정이면 한 개로 셈 · 관심 없으면 0',
  recoInterestFollowUps({ clientId: 'c1', recos: RC, interests: [...IN, { recId: 'r2', interestedAt: '2026-11-26T02:00:00Z' }, { recId: 'r1', interestedAt: '2026-11-26T03:00:00Z' }] }, today)[0]?.text === '추천 2개에 관심 있다고 하셨어요 — 연락드려 주세요' &&
  recoInterestFollowUps({ clientId: 'c1', recos: RC, interests: [] }, today).length === 0 && pendingInterests(RC, IN, null).map((p) => p.recId).join() === 'r1')
check('REC-11 0036 없음 · 되돌림 알아보기 — 다른 오류는 꺼짐으로 숨기지 않음 · 서버 한국어 글 그대로',
  isRecoOff({ message: 'Could not find the function public.portal_show_recommendation' }) && isRecoOff({ message: 'permission denied for function portal_recommendations' }) && isRecoOff({ message: 'permission denied for table portal_recommendation_interest' }) &&
  !isRecoOff({ message: 'JWT expired' }) && !isRecoOff({ message: 'permission denied for table operations_clients' }) &&
  recoErrorText({ message: '고객 화면에는 추천을 3개까지 올려요 — 하나를 내린 뒤 올려 주세요.' }, 'x').includes('3개까지') && recoErrorText({ code: '42501', message: 'not allowed' }, 'x') === '이 업체에 추천을 올릴 권한이 없어요.')

// ---------------- D-690 고객 화면 켜짐 점검 · 첫 주 ----------------
check('GS-01 서버 답 → 켜짐 · 꺼짐 · 모름 — 오류 없음 · 그 연결의 고객 아님 = 켜짐 / 함수 · 표 없음 · 권한 거둠 = 꺼짐 / 끊김 · 로그인 만료 = 모름(꺼졌다고 하지 않음)',
  probeState(null) === 'on' && probeState({ code: 'P0002', message: 'not found' }) === 'on' &&
  probeState({ code: 'PGRST202', message: 'Could not find the function public.portal_results_state(p_link_id) in the schema cache' }) === 'off' &&
  probeState({ code: 'PGRST205', message: "Could not find the table 'public.portal_recommendations' in the schema cache" }) === 'off' &&
  probeState({ code: '42501', message: 'permission denied for table portal_reports' }) === 'off' && probeState({ code: '42501', message: 'permission denied for function portal_result_receipts_since' }) === 'off' &&
  probeState({ message: 'Failed to fetch' }) === 'unknown' && probeState({ code: 'PGRST301', message: 'JWT expired' }) === 'unknown' && probeState(new TypeError('Load failed')) === 'unknown')
const FW = firstWeekSteps({ links: [{ id: 'l1', status: 'active' }, { id: 'l2', status: 'active' }, { id: 'l3', status: 'paused' }], visited: new Set(['l1', 'l3']), reports: [{ id: 'r1', status: 'published' }, { id: 'r2', status: 'published' }], reportSeen: new Set(['r1', 'rX']), reportAcked: new Set(), recosShown: 2, interests: 0, asks: { total: 3, open: 1 } })
check('GS-02 첫 주 — 연결(활성만) 2 · 와 봄 1(멈춘 연결 빼고) · 보고서 2편 · 열어 봄 1편(없는 보고서 id 안 셈) · 확인 0 · 문의 3(답 기다림 1 · D-691) · 추천 2 · 관심 0 · 차례 그대로',
  FW.map((s) => `${s.key}:${s.done ? 1 : 0}:${s.value}`).join('|') === 'link:1:2개|visit:1:1개 계정|report:1:2편|seen:1:1편|ack:0:0편|ask:1:3건 · 답 기다림 1|reco:0:추천 2개 · 관심 0', FW)
const askOf = (asks: { total: number; open: number } | null) => firstWeekSteps({ links: [], visited: new Set(), reports: [], reportSeen: new Set(), reportAcked: new Set(), recosShown: 0, interests: 0, asks }).find((s) => s.key === 'ask')
check('GS-04 문의 한 줄(D-691) — 0건 · 다 답함(답 기다림 없음) · 못 읽음은 "확인 못 함"(0 으로 보이지 않음)',
  askOf({ total: 0, open: 0 })?.value === '0건' && askOf({ total: 0, open: 0 })?.done === false && askOf({ total: 2, open: 0 })?.value === '2건' && askOf({ total: 2, open: 0 })?.done === true && askOf(null)?.value === '확인 못 함' && askOf(null)?.done === false)
check('GS-03 꺼진 것이 있을 때만 할 일 한 줄 — 꺼진 번호 · 묶음 파일 이름 · 다시 실행해도 같음 / 모름만 있으면 null',
  (growthFixText([{ key: '0033', label: '', state: 'on' }, { key: '0036', label: '', state: 'off' }]) ?? '').startsWith('꺼진 것 0036 — ') && (growthFixText([{ key: '0036', label: '', state: 'off' }]) ?? '').includes('apply_0033_0036_all.sql') &&
  growthFixText([{ key: '0033', label: '', state: 'on' }, { key: '0034', label: '', state: 'unknown' }]) === null)

// SUB (D-1008) 받은 고용지원금 → 성과 보고서 · 고객 보고서 초안 · 안부 문구
{
  const row = (id: string, programId: string, rounds: Record<string, unknown>[], clientId = 'c1') => ({ id, clientId, data: { name: '김비밀', birthDate: '1999-01-02', programId, rounds, memo: '내부 메모' } })
  const nameOf = (id: string) => ({ youth_jump: '청년일자리도약장려금', parental_leave: '육아휴직 지원금(사업주)' })[id] ?? ''
  const rows = [
    row('e1', 'youth_jump', [
      { month: 6, isPaid: true, received: 3_600_000, paidDate: '2026-11-20' },
      { month: 9, isPaid: false, received: 0, amount: 1_800_000 },
    ]),
    row('e2', 'youth_jump', [
      { month: 6, isPaid: true, received: '3600000', paidDate: '2026-11-25' },
      { month: 9, isPaid: true, received: 1_800_000, paidDate: '2025-12-30' },
    ]),
    row('e3', 'parental_leave', [
      { month: 3, isPaid: true, received: 450_000, paidDate: '' },
      { month: 6, isPaid: true, received: 0, amount: 450_000, paidDate: '2026-11-21' },
    ]),
    row('e4', 'custom_x', [{ month: 1, isPaid: true, received: 700_000, paidDate: '2026-11-22' }]),
    row('z1', 'youth_jump', [{ month: 6, isPaid: true, received: 9_000_000, paidDate: '2026-11-22' }], 'other'),
  ]
  const book = subsidyBookOf(rows, 'c1', nameOf)
  check('SUB-01 받은 회차만 — 예상액 · 다른 업체 0 · 받은 날이나 금액을 모르는 둘은 세지 않고 몇 건인지만', book.paid.length === 4 && book.unclear === 2 && !book.paid.some((p) => p.amount === 9_000_000), book)
  const bare = { ...rec, fundingApplications: [] } as ClientOpsRecord
  const r = buildClientReport(bare, today, 'year', undefined, book)
  check('SUB-02 올해 — 지원금마다 한 줄 · 720만(직원 2명 · 2번 입금 · 마지막 입금일) · 모르는 이름은 고용지원금 · 합계 790만',
    r.money.length === 2 && r.money[1].name === '청년일자리도약장려금' && r.money[1].amount === 7_200_000 && r.money[1].note === '직원 2명 · 2번 입금' && r.money[1].date === '2026-11-25' && r.money[0].name === '고용지원금' && r.headline.securedTotal === 7_900_000 && r.headline.securedBasis === 'executed', r.money)
  check('SUB-03 기간을 넓히면 작년에 받은 것도(3번 입금 · 900만)', buildClientReport(bare, today, 'last12', undefined, book).money.some((m) => m.amount === 9_000_000 && m.note === '직원 2명 · 3번 입금'))
  check('SUB-04 직원 이름 · 생년월일 · 메모는 보고서 · 카톡 요약 어디에도 없음', !/김비밀|1999|내부 메모/.test(JSON.stringify(r) + reportKakao(r)) && reportKakao(r).includes('확보한 자금(입금): 790만원'), reportKakao(r))
  const both = { ...rec, fundingApplications: [{ ...rec.fundingApplications[0], id: 'yj', programName: '2026 청년 일자리 도약 장려금', status: 'selected', resultAt: '2026-10-01', approvedAmount: 7_200_000, executedAmount: 7_200_000, executedAt: '2026-11-25' }] } as ClientOpsRecord
  const b = buildClientReport(both, today, 'year', undefined, book)
  check('SUB-05 신청 건에 같은 지원금을 적어 두었으면 두 번 세지 않는다(신청 건 하나 + 다른 지원금)', b.headline.securedTotal === 7_900_000 && b.money.length === 2 && b.subsidyOverlap.join() === '청년일자리도약장려금', b.money)
  check('SUB-06 화면에만 알리는 글 — 넣지 못한 건수 · 겹친 이름 · 없으면 빈 글', subsidyLeftText(book, b.subsidyOverlap).includes('2건은 넣지 않았어요') && subsidyLeftText(book, b.subsidyOverlap).includes('같은 이름') && subsidyLeftText({ paid: [], unclear: 0 }, []) === '')
  const plainR = buildClientReport(rec, today, 'year')
  check('SUB-07 고용지원금 기록이 없으면 예전 그대로', JSON.stringify(plainR) === JSON.stringify(buildClientReport(rec, today, 'year', undefined, { paid: [], unclear: 0 })) && plainR.money.every((m) => m.note === undefined))
  const dr = buildReportDraft({ record: bare, today, kind: 'progress', period: draftPeriod('2w', bare, today), subsidy: book })
  const ml = dr.sections.find((x) => x.key === 'money')?.lines ?? []
  check("SUB-08 고객 보고서 초안 '확보한 자금' — 입금 확인 720만원(직원 2명 · 2번 입금) · 이름 0", ml.some((l) => l.text === '청년일자리도약장려금 — 입금 확인 720만원 (직원 2명 · 2번 입금)') && !JSON.stringify(dr).includes('김비밀'), ml)
  {
    const app = (o: Record<string, unknown>) => ({ ...rec, fundingApplications: [{ ...rec.fundingApplications[0], id: 'yj', programName: '2026 청년 일자리 도약 장려금', status: 'selected', resultAt: '2026-10-01', approvedAmount: 7_200_000, executedAmount: null, executedAt: '', ...o }] }) as unknown as ClientOpsRecord
    const names = (x: ReturnType<typeof buildClientReport>) => x.money.map((m) => `${m.name}|${m.kind}|${m.amount}`).join(' / ')
    const noDate = buildClientReport(app({ status: 'submitted', executedAmount: 7_200_000 }), today, 'year', undefined, book)
    const old = buildClientReport(app({ status: 'submitted', executedAmount: 7_200_000, executedAt: '2025-03-02' }), today, 'year', undefined, book)
    check('SUB-10 신청 건의 입금이 그 보고서에 안 실리면(입금일 빈칸 · 다른 해) 받은 지원금을 빼지 않는다', noDate.headline.securedTotal === 7_900_000 && old.headline.securedTotal === 7_900_000 && !noDate.subsidyOverlap.length, [names(noDate), names(old)])
    const picked = buildClientReport(app({}), today, 'year', undefined, book)
    check('SUB-11 같은 지원금이 선정(입금 전)으로만 적혀 있고 실제로 받았으면 — 받은 줄 하나로', picked.money.length === 2 && picked.money.every((m) => m.kind === 'executed') && picked.headline.pendingTotal === 0, names(picked))
    const big = buildClientReport(app({ approvedAmount: 36_000_000 }), today, 'year', undefined, book)
    check('SUB-11b 선정 3,600만 가운데 720만만 받았으면 — 종이에는 받은 720만 한 줄 · 화면에는 나머지를 뺐다고 알린다(종이 · 카톡에는 없음)', big.money.length === 2 && big.headline.pendingTotal === 0 && big.subsidyShort.length === 1 && subsidyLeftText(book, big.subsidyOverlap, big.subsidyShort).includes('선정 3,600만원 가운데 받은 720만원만') && !reportKakao(big).includes('3,600') && picked.subsidyShort.length === 0, big.subsidyShort)
    const care = careLeftText(app({ approvedAmount: 36_000_000 }), { clientId: 'c1', companyName: '가', reason: 'quiet' } as never, today, book)
    check('SUB-14 안부 문구를 복사할 때도 넣지 못한 것을 알린다 · 받은 지원금 기록이 없으면 빈 글', care.includes('2건은 넣지 않았어요') && careLeftText(bare, { clientId: 'c1', companyName: '가', reason: 'quiet' } as never, today) === '', care)
    const other = buildClientReport(app({ programName: '스마트공장 구축 지원', approvedAmount: 50_000_000 }), today, 'year', undefined, book)
    check('SUB-12 다른 사업의 선정 금액은 받은 돈에 가려지지 않는다 — 카톡에 두 줄로(합치지 않음)', other.headline.securedTotal === 7_900_000 && other.headline.pendingTotal === 50_000_000 && reportKakao(other).includes('선정된 지원금(입금 전): 5,000만원'), reportKakao(other))
    const lo = buildReportDraft({ record: app({ executedAmount: 7_200_000, executedAt: '2026-11-20' }), today, kind: 'progress', period: draftPeriod('2w', bare, today), subsidy: book })
    check('SUB-13 고객 보고서 초안 — 넣지 못한 것은 화면에만(발행 글에는 없음)', !!lo.leftOut?.includes('2건은 넣지 않았어요') && !JSON.stringify(draftPayload(lo)).includes('넣지 않았어요') && buildReportDraft({ record: bare, today, kind: 'progress', period: draftPeriod('2w', bare, today) }).leftOut === undefined, lo.leftOut)
  }
  const msg0 = careMessage(r30, items30[0], today, '홍길동')
  const msg1 = careMessage(r30, items30[0], today, '홍길동', book)
  check("SUB-09 재계약 문구의 '자금 확보' 도 보고서와 같은 숫자", msg0 !== msg1 && /자금 확보 [0-9,]+만원|자금 확보 [0-9.]+억원/.test(msg1), msg1)
}

console.log(`\nportalGrowth: ${passed} passed, ${failed} failed`)
if (failed) process.exit(1)
