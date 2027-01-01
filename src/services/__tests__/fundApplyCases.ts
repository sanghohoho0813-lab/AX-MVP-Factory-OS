/** D-1080 정책자금 신청 준비 — 맞는 자금 → 신청 건 → 서류 부탁 · 신청하는 날 안내 · 냈는지 · 다음 달 · 들어온 돈까지 한 길로(grants.test 가 부른다) */
import type { ClientOpsRecord, FundingApplication } from '../../types/clientOps'
import { isGrantApp } from '../../types/clientOps'
import { normalizeClientOps, withFunding } from '../clientOpsService'
import { buildClientSchedule } from '../clientOpsSchedule'
import { buildDecisions, withDecisionAnswer } from '../decisions'
import { autoMetOn, fundingFactsOf } from '../feeStatus'
import { fundDocsOf, runningFund, withFundApplication, withoutFundApplication } from '../fundApply'
import { fundDayShort } from '../fundDay'
import { activeApplications, applicationBoard, applyNews, applyReadiness, grantDocRequestLines, grantDocRequestMessage, openApplications } from '../grants/grantApply'
import { applyAsks } from '../grants/applyFollow'
import { kosmeClients } from '../kosmeClients'
import { outboundNotices } from '../outbound'
import { policyOngoing } from '../policyOngoing'

type Check = (name: string, ok: boolean, detail?: unknown) => void

const BASE = {
  id: 'fa1',
  companyName: '우일산업(주)',
  representativeName: '김우일',
  status: 'active',
  contactPhone: '010-1234-5678',
  establishedAt: '2021-03-02',
  businessCategory: '제조업',
  businessItem: '금속 부품',
  industry: '제조업',
  employeeCount: '12',
  businessAddress: '충남 천안시 서북구 1',
  businessNumber: '123-81-12345',
}
const mk = (over: Record<string, unknown> = {}): ClientOpsRecord => normalizeClientOps({ ...BASE, ...over } as never)

export function runFundApply(check: Check): void {
  const T = '2027-01-02'
  const r0 = mk()
  const got = withFundApplication(r0, { org: 'kosme', key: 'startup' }, T)
  const a = got?.app as FundingApplication
  check('FA1 맞는 자금 하나로 신청 건 — 기관 · 이름 · 회사가 있는 곳의 첫 신청 날', !!got?.created && a.programName === '중진공 창업기업지원융자' && a.status === 'preparing' && a.applyOpenDate === '2027-01-04' && a.applyDueDate === '2027-01-05' && a.fund?.year === 2027, a)
  const labels = (a.docs ?? []).map((d) => d.label)
  check('FA2 낼 서류 — 발급 · 제출하는 것만(사진 · 신분증 0) · 국세 · 지방세 따로 · 신청서는 맨 끝', labels.includes('사업자등록증') && labels.includes('국세 납세증명서') && labels.includes('지방세 납세증명서') && labels.includes('4대보험 가입자 명부') && labels.at(-1) === '신청서 · 사업계획서' && !labels.some((l) => /신분증|사진|광고/.test(l)), labels)
  const rec = got!.record
  const back = normalizeClientOps(JSON.parse(JSON.stringify(rec)) as never)
  check('FA3 저장했다 읽어도 기관 · 여는 날이 남는다 · 예전 건에는 칸이 생기지 않는다', back.fundingApplications[0].fund?.key === 'startup' && back.fundingApplications[0].applyOpenDate === '2027-01-04' && !('fund' in mk({ fundingApplications: [{ id: 'o', programName: '운전자금' }] }).fundingApplications[0]))
  check('FA4 또 눌러도 한 건 — 중진공은 하나, 소상공인은 따로', withFundApplication(rec, { org: 'kosme', key: 'growth' }, T)?.created === false && withFundApplication(rec, { org: 'kosme', key: 'growth' }, T)?.record === rec && !runningFund(rec, 'semas'))
  const gg = withFundApplication(mk({ businessAddress: '경기 화성시 1' }), { org: 'kosme', key: 'startup' }, T)!.app
  const unknown = withFundApplication(mk({ businessAddress: '' }), { org: 'kosme', key: 'startup' }, T)!.app
  const late = withFundApplication(r0, { org: 'kosme', key: 'startup' }, '2027-01-20')!.app
  check('FA5 경기는 1/6 ~ 7 · 주소를 모르거나 첫 신청이 지났으면 날짜를 비운다', gg.applyOpenDate === '2027-01-06' && gg.applyDueDate === '2027-01-07' && !unknown.applyOpenDate && !unknown.applyDueDate && !late.applyOpenDate && !late.applyDueDate)
  const s = withFundApplication(mk({ employeeCount: '3' }), { org: 'semas', key: 'weak' }, T)!
  check('FA6 소상공인 자금 — 여는 날만(마감 없음)', /^소상공인 /.test(s.app.programName) && !!s.app.applyOpenDate && s.app.applyDueDate === '' && s.app.institution.includes('소상공인시장진흥공단'), s.app)
  check('FA7 표가 맞는 해가 아니면 만들지 않는다 · 모르는 자금도', withFundApplication(r0, { org: 'kosme', key: 'startup' }, '2028-01-03') === null && withFundApplication(r0, { org: 'kosme', key: 'none' }, T) === null)

  // 손으로 적어 둔 건 · 떨어진 건
  const hand = mk({ fundingApplications: [{ id: 'h', programName: '중진공 운전자금', status: 'watching', applyDueDate: '2027-02-03', note: '상담함' }] })
  const joined = withFundApplication(hand, { org: 'kosme', key: 'startup' }, T)!
  check('FA8 손으로 적어 둔 준비 전 건에 잇는다 — 새로 만들지 않고 적은 마감 · 메모 · 이름 그대로', !joined.created && joined.record.fundingApplications.length === 1 && joined.app.applyDueDate === '2027-02-03' && joined.app.note === '상담함' && joined.app.programName === '중진공 운전자금' && joined.app.status === 'preparing' && !!joined.app.docs?.length)
  const lost = mk({ fundingApplications: [{ id: 'l', programName: '중진공 창업자금', status: 'rejected', resultAt: '2026-09-20', submittedAt: '2026-08-03' }] })
  check('FA9 지난번 떨어진 건이 있으면 그 건에 잇는다', withFundApplication(lost, { org: 'kosme', key: 'startup' }, T)!.app.retryOf === 'l')
  const undone = withoutFundApplication(rec, a.id)
  const touched = withFunding(rec, a.id, { docs: (a.docs ?? []).map((d, i) => (i ? d : { ...d, done: true })) })
  check('FA10 되돌리기 — 방금 만든 것만 빠지고, 진행한 것이 있으면 그대로', undone.fundingApplications.length === 0 && undone.activity.length === r0.activity.length && withoutFundApplication(touched, a.id) === touched)

  // 지원사업이 아니다 — 성공보수 · 진행판 · 지금 상태
  const paid = withFunding(rec, a.id, { status: 'selected', resultAt: '2027-02-01', executedAmount: 100_000_000, executedAt: '2027-02-10' })
  check('FA11 정책자금이다 — 들어온 돈이 계약의 정책자금 조건으로 · 지원사업 진행판에는 없음', !isGrantApp(a) && fundingFactsOf(paid.fundingApplications).executedTotal === 100_000_000 && autoMetOn('funding_50m', paid.fundingApplications) === '2027-02-10' && applicationBoard([rec], T).preparing.length === 0)
  check('FA12 신청 탭 · 서류 챙기기에는 나온다 · 돈을 적으면 끝', activeApplications(rec).length === 1 && openApplications(rec).length === 1 && activeApplications(withFunding(rec, a.id, { status: 'selected' })).length === 1 && activeApplications(paid).length === 0)
  const on = policyOngoing(rec, T)
  check('FA13 지금 상태 한 줄에 신청하는 날', on?.state === 'preparing' && on.text === '중진공 창업기업지원융자를 신청 준비하는 중이에요 · 신청 1/4 ~ 1/5', on)
  const before = kosmeClients([r0], T)
  const after = kosmeClients([rec], T)
  check('FA14 공고에 맞는 내 업체 — 준비를 걸면 신청할 곳에서 진행 중으로 옮겨 간다', before.open.length === 1 && before.open[0].fundKey !== '' && after.open.length === 0 && after.busy.length === 1)

  // D-1089 업력 · 나이는 신청서를 내는 날로(공고 12쪽) — 접수 첫날에 문턱을 넘는 회사에 그 날짜를 권하지 않는다
  const edge = (over: Record<string, unknown>, day: string) => kosmeClients([mk({ businessAddress: '경기 화성시 1', ...over })], day)
  const seven = { establishedAt: '2020-01-06' }
  check('FA14b 접수 첫날(1/6)에 업력 7년이 되는 회사 — 나흘 전에도 창업기업지원융자를 말하지 않는다 · 하루 차이면 말한다', edge(seven, '2027-01-02').open.every((r) => r.fundKey !== 'startup') && edge(seven, '2027-01-02').open.length === edge(seven, '2027-01-06').open.length && edge({ establishedAt: '2020-01-07' }, '2027-01-02').open[0]?.fundKey === 'startup', edge(seven, '2027-01-02').open.map((r) => r.fundKey))
  check('FA14c 접수 첫날에 만 40세가 되는 대표 — 청년전용창업자금을 말하지 않는다', edge({ representativeBirth: '1987-01-06' }, '2027-01-02').open[0]?.fundKey === 'startup' && edge({ representativeBirth: '1987-01-07' }, '2027-01-02').open[0]?.fundKey === 'youth', edge({ representativeBirth: '1987-01-06' }, '2027-01-02').open.map((r) => r.fundKey))

  // 서류 부탁 글
  const ask = grantDocRequestMessage(rec, a, T)
  check('FA15 서류 부탁 — 마감이 아니라 신청하는 날 · 그 전날까지 · 기관 안에서 쓰는 말 0', ask.includes('김우일 대표님') && ask.includes('신청하는 날: 1월 4일(월) ~ 1월 5일(화)') && ask.includes('1월 3일(일)까지') && ask.includes('국세 납세증명서 (발급: 홈택스)') && ask.includes('부가세과세표준증명원 (발급: 홈택스)') && !/마감|판정|가능성|한도|금리|만원|억/.test(ask), ask)
  const sm = grantDocRequestMessage(s.record, s.app, T)
  check('FA16 여는 날만 있는 자금 — 그날부터라고', /신청하는 날: 1월 \d+일\(.\)부터/.test(sm) && !sm.includes('마감'), sm)
  const none = grantDocRequestMessage(r0, { ...late }, '2027-01-20')
  check('FA17 날을 모르면 날짜 줄이 없다', !none.includes('신청하는 날:') && none.endsWith('감사합니다.'), none)
  check('FA18 부탁한 것을 남길 때 확인할 날은 신청하는 날보다 늦지 않게', grantDocRequestLines(rec, a, T).due <= '2027-01-04' && grantDocRequestLines(rec, a, T).title === '중진공 창업기업지원융자 신청 서류', grantDocRequestLines(rec, a, T))
  const rd = applyReadiness(rec, a, T)
  check('FA19 서류 수 — 고객에게 받을 것과 우리가 챙길 것', rd.total === labels.length && rd.needFromUs.map((v) => v.label).join() === '신청서 · 사업계획서' && rd.needFromClient.length + rd.needFromUs.length + rd.ready === rd.total)
  const done = { ...a, docs: (a.docs ?? []).map((d) => ({ ...d, done: true })) }
  check('FA20 다 받았으면 신청하는 날 다시 안내한다고 · 우리가 신청서를 쓴다고 하지 않음', grantDocRequestMessage(rec, done, T).includes('신청하는 날에 맞춰 다시 안내드리겠습니다') && !grantDocRequestMessage(rec, done, T).includes('신청서 작성이'))
  check('FA21 접수 소식 — 대표님이 직접 내신 신청이라 접수했다고 하지 않는다', applyNews(rec, { ...a, status: 'submitted' }, 'submitted', T).title === "'중진공 창업기업지원융자' 신청이 접수되었습니다")

  // 신청하는 날 안내
  const mine = (r: ClientOpsRecord, day: string) => outboundNotices([r], day, '박컨설').filter((n) => n.kind === 'apply')
  const n1 = mine(rec, T)
  check('FA22 사흘 전부터 마지막 날까지 한 줄 · 그 앞뒤에는 없음', mine(rec, '2026-12-31').length === 0 && mine(rec, '2027-01-01').length === 1 && n1.length === 1 && mine(rec, '2027-01-05').length === 1 && mine(rec, '2027-01-06').length === 0)
  check('FA23 글 — 날 · 어디서 · 직접 내신다는 것까지(금액 · 가능성 · 금리 0)', n1[0].text.includes('· 신청하는 날: 1월 4일(월) ~ 1월 5일(화)') && n1[0].text.includes('www.kosmes.or.kr') && n1[0].text.includes('직접 내셔야') && !/억|만원|금리|가능성|판정|한도/.test(n1[0].text), n1[0].text)
  check('FA24 제목 — 언제부터인지', n1[0].title === '중진공 창업기업지원융자 신청 · 2일 뒤부터' && mine(rec, '2027-01-03')[0].title.endsWith('내일부터') && mine(rec, '2027-01-04')[0].title.endsWith('오늘부터') && mine(rec, '2027-01-05')[0].title.endsWith('오늘까지'), n1[0].title)
  const mark = n1[0].mark as { id: string }
  const sent = normalizeClientOps({ ...rec, notices: { [mark.id]: T } } as never)
  check('FA25 보냈으면 다시 안 뜨고, 날짜를 바꾸면 새로', sent.notices?.[mark.id] === T && mine(sent, T).length === 0 && mine(withFunding(sent, a.id, { applyOpenDate: '2027-02-02', applyDueDate: '2027-02-03' }), '2027-02-01').length === 1)
  const so = s.app.applyOpenDate as string
  const at = (n: number) => new Date(Date.parse(`${so}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
  check('FA26 여는 날만 있으면 연 지 사흘까지 · 예산이 다 쓰이면 닫힌다고', mine(s.record, at(-3)).length === 1 && mine(s.record, at(3)).length === 1 && mine(s.record, at(4)).length === 0 && mine(s.record, at(0))[0].text.includes('예산이 다 쓰이면'))
  check('FA27 접수했으면 안내하지 않는다 · 손으로 적은 건 · 지원사업도', mine(withFunding(rec, a.id, { status: 'submitted' }), T).length === 0 && mine(mk({ fundingApplications: [{ id: 'z', programName: '운전자금', status: 'preparing', applyDueDate: '2027-01-04' }] }), T).length === 0)

  // 일정 · 냈나요 · 다음 달
  const plan = buildClientSchedule(rec, T).filter((x) => x.kind === 'funding')
  check('FA28 일정 — 신청 시작 · 마지막 날', plan.some((x) => x.date === '2027-01-04' && x.title === '신청 시작 — 중진공 창업기업지원융자') && plan.some((x) => x.date === '2027-01-05'), plan)
  const qs = (r: ClientOpsRecord, day: string) => applyAsks(r, day).map((x) => `${x.kind}:${x.on}`).join()
  check('FA29 마지막 날이 지나면 냈는지 · 여는 날만 있으면 사흘 뒤', qs(rec, '2027-01-05') === '' && qs(rec, '2027-01-06') === 'submit:2027-01-05' && qs(s.record, at(2)) === '' && qs(s.record, at(3)) === `submit:${so}`)
  const dec = (r: ClientOpsRecord, day: string) => buildDecisions(r, day, []).find((d) => d.kind === 'apply')
  const d1 = dec(rec, '2027-01-06')!
  const no = withDecisionAnswer(rec, d1, 'no', '2027-01-06', '2027-01-06T03:00:00.000Z')
  const kept = no.fundingApplications[0]
  check('FA30 못 냈어도 그만두는 것이 아니다 — 준비 중 · 지난 날짜를 비움', d1.noLabel.startsWith('못 냈어요') && kept.status === 'preparing' && kept.applyDueDate === '' && !kept.applyOpenDate, { d1, kept })
  const back2 = normalizeClientOps(JSON.parse(JSON.stringify(no)) as never)
  const feb = dec(back2, '2027-02-01')
  check('FA31 중진공은 새 달 초에 다시 묻는다 — 같은 달 · 열흘 뒤에는 묻지 않음', !dec(back2, '2027-01-20') && feb?.title === "'중진공 창업기업지원융자' — 2월 신청에 낼까요?" && !!feb.yesPath && !dec(back2, '2027-02-15'), feb)
  const skip = withDecisionAnswer(back2, feb!, 'no', '2027-02-01', '2027-02-01T03:00:00.000Z')
  check('FA32 이번 달은 안 낸다고 하면 그 달은 조용 · 다음 달에 다시', skip.fundingApplications[0].status === 'preparing' && !dec(skip, '2027-02-05') && dec(skip, '2027-03-02')?.title.includes('3월') === true)
  const d2 = dec(s.record, at(3))!
  const notYet = withDecisionAnswer(s.record, d2, 'no', at(3), `${at(3)}T03:00:00.000Z`)
  check('FA33 여는 날만 있는 자금 — 아직이면 그대로 두고 2주 뒤 다시', d2.noLabel === '아직이에요' && notYet.fundingApplications[0].status === 'preparing' && !dec(notYet, at(5)) && !!dec(notYet, at(17)), d2)
  const yes = withDecisionAnswer(rec, d1, 'yes', '2027-01-06', '2027-01-06T03:00:00.000Z').fundingApplications[0]
  check('FA34 냈으면 접수 · 접수일은 마지막 날', yes.status === 'submitted' && yes.submittedAt === '2027-01-05', yes)
  check('FA35 지원사업 건의 안 냈어요는 예전 그대로 그만둠', (() => {
    const g = mk({ fundingApplications: [{ id: 'g', programName: '수출바우처', status: 'preparing', noticeId: 'n', docs: [{ label: '사업자등록증', done: false }], applyDueDate: '2027-01-02' }] })
    const q = dec(g, '2027-01-06')!
    return q.noLabel === '안 냈어요' && withDecisionAnswer(g, q, 'no', '2027-01-06', '2027-01-06T03:00:00.000Z').fundingApplications[0].status === 'given_up'
  })())
  check('FA36 신청 날 짧게 — 앞 · 안 · 뒤', fundDayShort(a, T) === '1/4 ~ 1/5' && fundDayShort(a, '2027-01-04') === '1/5까지' && fundDayShort(a, '2027-01-06') === '' && fundDayShort(s.app, T).endsWith('부터'))
  const solo = fundDocsOf(mk({ companyName: '우일공방', businessNumber: '123-05-12345', employeeCount: '0' }), T).map((d) => d.label)
  check('FA37 개인사업자 · 직원 없음 — 법인 서류 · 가입자 명부를 부탁하지 않음', !solo.some((l) => /법인|주주|가입자/.test(l)) && solo.includes('사업자등록증'), solo)
}

/** 말로 — 준비 · 접수 · 목록 · 업체 한 줄(grants.test 가 부른다) */
export async function runFundSay(check: Check): Promise<void> {
  const { planCommand } = await import('../command/router')
  const { fundOutcome } = await import('../command/fundAct')
  const { runListAsk } = await import('../command/listRun')
  const { clientInfoResult, clientTextResult } = await import('../command/clientCommand')
  const { NOTICE_KIND_WORD } = await import('../outbound')
  const T = '2027-01-02'
  const clients = [{ id: 'fa1', companyName: '우일산업(주)' }, { id: 'h1', companyName: '한솔테크(주)' }]
  const plan = (text: string, more: Record<string, unknown> = {}) => planCommand(text, { clients, today: T, ...more } as never)
  const fund = (text: string, more = {}) => {
    const p = plan(text, more)
    return p?.kind === 'client-edit' ? p.cmd.fund : undefined
  }
  check('FA40 말로 신청 준비 — 기관을 말하면 그 기관 · 안 말하면 둘 다 본다', fund('우일산업 중진공 신청 준비해 줘')?.org === 'kosme' && fund('우일산업 소상공인 자금 신청 준비해줘')?.org === 'semas' && fund('우일산업 정책자금 신청 준비 시작해 줘')?.org === '' && fund('우일산업 정책자금 신청해 줘')?.do === 'start')
  check('FA41 접수했다는 말 — 늘 한 번 누르게 · 맞는 건이 없으면 예전 뜻(할 일 끝내기)', (() => {
    const p = plan('우일산업 중진공 접수했어')
    return p?.kind === 'client-edit' && p.cmd.fund?.do === 'submitted' && p.cmd.ask === true && plan('우일산업 중진공 접수했어', { skip: ['client-edit'] })?.kind === 'todo-edit'
  })())
  const not = ['우일산업 정책자금 신청 서류 요청 문구 써 줘', '우일산업 정책자금 업무 시작해 줘', '우일산업 중진공 신청 준비하지 마', '우일산업 정책자금 신청했어?', '우일산업 중진공 신청해도 돼?', '내일 우일산업 중진공 신청하라고 알려 줘', '중진공 신청 준비해 줘', '우일산업 정책자금 신청 방법 알려 줘']
  check('FA42 다른 뜻의 말은 받지 않는다', not.every((t) => !fund(t)), not.filter((t) => fund(t)))
  check('FA43 구독 고객 계정 — 판정이 드는 준비는 닫고, 접수했다는 말만', !fund('우일산업 중진공 신청 준비해 줘', { basic: true }) && fund('우일산업 정책자금 접수했어', { basic: true })?.do === 'submitted')

  const cmd = (text: string) => (plan(text) as { cmd: never }).cmd
  const r0 = mk()
  const made = fundOutcome(cmd('우일산업 중진공 신청 준비해 줘'), r0, T)
  const rec = made.type === 'write' ? made.next : r0
  check('FA44 실행 — 카드의 단추와 같은 건 · 신청하는 날 · 맡는 곳 · 되돌리기', made.type === 'write' && rec.fundingApplications[0]?.fund?.org === 'kosme' && made.result.rows[0].value.includes('신청 1/4 ~ 1/5') && made.result.rows.some((x) => x.label === '맡는 곳') && made.revert(rec).fundingApplications.length === 0, made)
  const again = fundOutcome(cmd('우일산업 정책자금 신청 준비해 줘'), rec, T)
  check('FA45 이미 있으면 새로 만들지 않고 지금 어디까지인지', again.type === 'info' && /신청 준비 중 · 신청 1\/4 ~ 1\/5 · 서류 \d+\/\d+/.test(again.result.rows[0].value), again)
  const bare = fundOutcome(cmd('우일산업 중진공 신청 준비해 줘'), mk({ establishedAt: '', businessCategory: '', industry: '', businessItem: '' }), T)
  check('FA46 자료가 없으면 만들지 않고 무엇이 필요한지', bare.type === 'info' && !bare.result.ok && bare.result.links.some((l) => l.path.includes('diagnosis')), bare)
  const sent = fundOutcome(cmd('우일산업 중진공 접수했어'), rec, T)
  check('FA47 접수 — 상태 · 접수일 · 되돌리면 준비 중 그대로', sent.type === 'write' && sent.next.fundingApplications[0].status === 'submitted' && !!sent.next.fundingApplications[0].submittedAt && sent.revert(sent.next).fundingApplications[0].status === 'preparing' && sent.revert(sent.next).fundingApplications[0].submittedAt === null, sent)

  const list = (text: string, rows: ClientOpsRecord[]) => {
    const p = plan(text)
    return p?.kind === 'list' ? runListAsk(p.ask, rows, T, () => true) : null
  }
  const other = mk({ id: 'h1', companyName: '한솔테크(주)', fundingApplications: [{ id: 'g', programName: '수출바우처', status: 'preparing', noticeId: 'n', docs: [{ label: '사업자등록증', done: false }], applyDueDate: '2027-01-20' }, { id: 'b', programName: '도전만', status: 'watching', noticeId: 'm' }] })
  const all = list('신청 준비 중인 업체 어디야', [rec, other])
  check('FA48 준비 중인 곳 — 정책자금 · 지원사업 한 목록 · 도전 표시만 한 것은 빠짐', all?.rows.length === 2 && all.rows[0].label === '우일산업(주)' && all.rows[1].value.includes('마감 1/20') && !JSON.stringify(all).includes('도전만'), all)
  check('FA49 정책자금만 · 결과를 기다리는 곳만', list('정책자금 신청 준비 중인 업체 어디야', [rec, other])?.rows.length === 1 && list('정책자금 접수하고 결과 기다리는 업체 어디야', [rec, other])?.rows.length === 0 && list('정책자금 심사 중인 업체 어디야', [sent.type === 'write' ? sent.next : rec, other])?.rows.length === 1, [list('정책자금 신청 준비 중인 업체 어디야', [rec, other]), plan('정책자금 접수하고 결과 기다리는 업체 어디야'), plan('정책자금 심사 중인 업체 어디야')])

  const work = plan('우일산업 정책자금 어디까지 됐어')
  const info = work?.kind === 'client' && work.ask.kind === 'info' ? clientInfoResult(work.ask, rec, T) : null
  check('FA50 업체 한 줄 — 어디까지 됐는지에 신청 건도', !!info?.rows.some((x) => x.label === '중진공 창업기업지원융자' && x.value.startsWith('신청 준비 중')), info)
  const ask = plan('우일산업 신청하는 날 안내 문구 줘')
  const text = ask?.kind === 'client' && ask.ask.kind === 'text' ? clientTextResult(ask.ask, rec, outboundNotices([rec], T, '박컨설'), NOTICE_KIND_WORD, T) : null
  check('FA51 말로 신청하는 날 안내 문구', JSON.stringify(text ?? '').includes('신청하는 날: 1월 4일(월) ~ 1월 5일(화)'), text)
}
