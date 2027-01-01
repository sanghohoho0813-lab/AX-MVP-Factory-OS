/** D-1092 미리 준비할 사업 — 표 · 맞는 업체 · 진짜 공고와 잇기 · 문구 · 일정표 · 말 */
import type { ClientOpsRecord } from '../../types/clientOps'
import { normalizeClientOps } from '../clientOpsService'
import { deadlineOf, type GrantNotice } from '../grants/grantMatch'
import { applicationFor, withGrantApplication } from '../grants/grantApply'
import { grantClients } from '../grants/grantView'
import { noticeMessage } from '../grants/grantText'
import { profileOfRecord } from '../grants/grantProfile'
import { profileFromQuery } from '../grants/grantText'
import { newsNow, newsOfTopic, newsTopics } from '../yearNews'
import { SEASON_ON, SEASON_PROGRAMS, seasonBeside, seasonDue, seasonFor, seasonForProfile, seasonNotices, seasonReach, seasonRows, seasonSay } from '../grants/season'
import { buildDecisions, withDecisionAnswer } from '../decisions'
import { buildYearPlan } from '../yearPlan'
import { grantsAsk } from '../command/grantsCommand'
import { runGrantsAsk } from '../command/grantsRun'

type Check = (name: string, ok: boolean, detail?: unknown) => void
const T = '2027-01-01'
const mk = (o: Record<string, unknown>): ClientOpsRecord => normalizeClientOps({ id: String(o.companyName), status: 'signed', ...o } as never)
const real = (id: string, title: string, o: Partial<GrantNotice> = {}): GrantNotice =>
  ({ ...seasonNotices([], T)[0], opensMonth: undefined, opensUntil: undefined, prepare: undefined, blocks: undefined, sourceDoc: undefined, id, title, agency: '중소벤처기업부', operator: '창업진흥원', applyStart: '2027-01-20', applyEnd: '2027-02-10', deadlineKind: 'date', target: '', amountText: '', url: `https://www.bizinfo.go.kr/${id}`, source: 'bizinfo', postedAt: '2027-01-15', ...o }) as GrantNotice

export function runSeason(check: Check): void {
  const ns = seasonNotices([], T)
  const by = (k: string, list: readonly GrantNotice[] = ns) => list.find((n) => n.id === `season:${k}`)
  const maker = mk({ companyName: '다움에너지(주)', industry: '태양광 설비 제조', businessAddress: '전라남도 나주시 1', establishedAt: '2022-05-10', employeeCount: '6' })
  const cafe = mk({ companyName: '봄날카페', industry: '음식점 · 카페', businessAddress: '부산광역시 수영구 1', establishedAt: '2024-09-10', employeeCount: '2' })
  const titles = (r: ClientOpsRecord, list: readonly GrantNotice[] = ns, t = T) => seasonFor(r, list, t).map((m) => m.notice.title)

  check('SE1 표 — 열쇠가 겹치지 않고 · 모두 자격 · 공고 번호 · 때가 있다', new Set(SEASON_PROGRAMS.map((x) => x.key)).size === SEASON_PROGRAMS.length && SEASON_PROGRAMS.every((x) => x.target && x.doc && x.post && (x.from || x.month)), SEASON_PROGRAMS.length)
  check('SE2 이름은 그 사업의 공고를 알아보는 낱말에 걸린다(진짜 공고가 나오면 이 이름으로 잇는다)', SEASON_PROGRAMS.filter((x) => !x.find.test(x.title) && !['micro-local-goods', 'export-voucher-trade'].includes(x.key)).length === 0, SEASON_PROGRAMS.filter((x) => !x.find.test(x.title)).map((x) => x.key))
  check('SE3 정부 계획이 나오기 전 날짜로 보면 아무것도 없다', seasonNotices([...[]], '2026-12-30').length === 0 && SEASON_ON === '2026-12-31')
  const label = (k: string, t = T) => deadlineOf(by(k) as GrantNotice, t).label
  check('SE4 달만 정해진 사업은 날짜를 지어내지 않는다', label('rnd-startup') === '4월 접수 예정' && label('startup-early') === '이번 달 공고 예정' && label('startup-univ') === '1 ~ 2월 공고 예정' && label('startup-early', '2027-02-05') === '1월 예정 — 공고 확인' && label('overseas-cert-1') === '이번 달 접수 예정', [label('rnd-startup'), label('startup-early'), label('overseas-cert-1')])
  check('SE5 그 달이 지나면 내린다 · 마감이 지난 것도', !seasonNotices([...[]], '2027-03-02').some((n) => n.id === 'season:startup-early' || n.id === 'season:robot') && seasonNotices([...[]], '2027-07-01').length === 1)
  check('SE6 예산이 떨어질 때까지 받는 사업은 그렇게 말한다', label('micro-emp-insurance') === '예산이 떨어질 때까지')

  check('SE7 카페에 연구 · 수출 · 스마트공장 사업을 꺼내지 않는다', titles(cafe).length > 0 && !titles(cafe).some((t) => /연구|기술개발|수출|공장|로봇|자동화|창업도약/.test(t)), titles(cafe))
  check('SE8 업종 · 설립일을 모르는 업체에는 늘어놓지 않는다', seasonFor(mk({ companyName: '빈칸상사' }), ns, T).length === 0)
  const again = mk({ companyName: '새출발', industry: '소프트웨어 개발 · 정보통신업', businessAddress: '서울특별시 강남구', establishedAt: '2025-03-01', employeeCount: '3' })
  check('SE9 폐업 · 재창업 이야기가 기록에 없으면 재도전 · 희망리턴을 먼저 꺼내지 않는다', !titles(again).some((t) => /재도전|희망리턴/.test(t)) && titles({ ...again, notes: '예전 회사 폐업 후 다시 창업' }).some((t) => /재도전/.test(t)))
  check('SE10 물어봐야 아는 조건이 있는 사업은 조건 맞음이라고 하지 않는다', seasonFor(maker, ns, T).filter((m) => /로봇|수출성장|산재보험료/.test(m.notice.title)).every((m) => m.verdict === 'check' && m.reasons.some((x) => x.key === 'ask0' && x.state === 'unknown')))
  const seven = mk({ companyName: '칠년차', industry: '소프트웨어 개발 · 정보통신업', businessAddress: '서울특별시 강남구', establishedAt: '2020-02-20', employeeCount: '8' })
  check('SE11 업력은 접수가 열리는 때로 본다 — 지금 6년이어도 4월에는 7년이면 빠진다', titles(seven).includes('창업도약패키지') && !titles(seven).includes('창업성장기술개발(성장연계)'), titles(seven))
  const lab = mk({ companyName: '연구가', industry: '소프트웨어 개발 · 정보통신업', businessAddress: '대전광역시 유성구', establishedAt: '2023-09-10', employeeCount: '12', facts: undefined, certifications: '' })
  check('SE12 연구인력 사업은 연구소가 기록에 있는 업체에만', !titles(lab).some((t) => /연구인력/.test(t)))

  const lastFail = mk({ ...maker, companyName: '다시해', fundingApplications: [{ id: 'f1', programName: '2026년 창업도약패키지 창업기업 모집', status: 'rejected', createdAt: '2026-02-01', applyDueDate: '2026-02-20' }] })
  const open = real('B1', '2027년 창업도약패키지 창업기업 모집 공고', { applyStart: '2026-12-28', applyEnd: '2027-01-25' })
  const soon = real('B2', '2027년 초기창업패키지 창업기업 모집 공고')
  const other = real('B3', '경기도 소상공인 온라인 판로 지원사업', { agency: '경기도', operator: '경기도시장상권진흥원' })
  const merged = seasonNotices([open, soon, other], T)
  check('SE13 진짜 공고가 접수 중이면 그 날짜 · 주소로 · 계속 짚는다', by('startup-jump', merged)?.realId === 'B1' && by('startup-jump', merged)?.applyEnd === '2027-01-25' && by('startup-jump', merged)?.url.endsWith('B1') === true && deadlineOf(by('startup-jump', merged) as GrantNotice, T).open)
  check('SE14 접수 전 공고도 그 날짜로 · 달 말은 하지 않는다', by('startup-early', merged)?.applyStart === '2027-01-20' && !by('startup-early', merged)?.opensMonth && deadlineOf(by('startup-early', merged) as GrantNotice, T).label === '1월 20일 접수 시작')
  check('SE15 이름이 비슷한 지자체 공고에 잇지 않는다', !by('micro-online', merged)?.realId && merged.some((n) => n.id === 'B3'))
  const host = real('B4', '2027년 중소기업 스마트서비스 지원 사업 주관기관 모집 공고', { operator: '중소벤처기업진흥공단', applyStart: '2026-12-29', applyEnd: '2027-01-18' })
  check('SE16-1 사업을 맡을 기관을 뽑는 공고에 잇지 않는다 · 목록에도 넣지 않는다', !by('smart-service', seasonNotices([host], T))?.realId && by('smart-service', seasonNotices([host], '2027-01-20')) !== undefined && !seasonNotices([{ ...host, applyStart: '2027-01-10' }], T).some((n) => n.id === 'B4'))
  check('SE16-2 계획한 달에 안 나온 사업은 한 달 더 두고 그 뒤에 내린다', seasonNotices([], '2027-02-10').some((n) => n.id === 'season:startup-jump') && !seasonNotices([], '2027-03-02').some((n) => n.id === 'season:startup-jump') && seasonSay(lastFail, seasonNotices([], '2027-02-10'), '2027-02-10')[0]?.includes('곧 공고가 나올 예정'))
  check('SE16 진짜 공고가 끝났으면 뺀다', !by('startup-jump', seasonNotices([{ ...open, applyEnd: '2027-01-20' }], '2027-01-25')))

  // 신청 준비
  const early = withGrantApplication(maker, by('startup-jump') as GrantNotice)
  check('SE17 공고 전에 신청 준비 — 낼 서류가 생기고 마감은 비워 둔다', early.created && early.app.noticeId === 'season:startup-jump' && (early.app.docs?.length ?? 0) > 0 && early.app.applyDueDate === '')
  check('SE18 진짜 공고가 나오면 준비하던 그 건으로 안다(두 건이 되지 않게)', applicationFor(early.record, open)?.id === early.app.id)
  const ask = buildDecisions(early.record, T, [open, soon]).find((d) => d.effect.type === 'grant-join')
  check('SE19 공고가 나오면 저절로 잇지 않고 묻는다', !!ask && ask.title.includes('창업도약패키지') && ask.why.includes('1/25까지') && early.record.fundingApplications[0].noticeId === 'season:startup-jump', ask?.title)
  const joined = ask ? withDecisionAnswer(early.record, ask, 'yes', [open, soon], `${T}T03:00:00.000Z`) : early.record
  const a = joined.fundingApplications[0]
  check('SE20 [이 공고 맞아요] — 공고 주소 · 마감이 들어가고 모아 둔 서류는 그대로 · 한 건', joined.fundingApplications.length === 1 && a.noticeId === 'B1' && a.applyDueDate === '2027-01-25' && a.docs?.length === early.app.docs?.length && a.programName === open.title, [a.noticeId, a.applyDueDate, a.programName])
  check('SE21 [다른 사업이에요] — 건을 바꾸지 않는다', !!ask && withDecisionAnswer(early.record, ask, 'no', [open, soon], `${T}T03:00:00.000Z`).fundingApplications[0].noticeId === 'season:startup-jump')
  check('SE22 진짜 공고로 먼저 준비한 건은 이 목록에서도 그 건으로', applicationFor(withGrantApplication(maker, open).record, by('startup-jump', merged) as GrantNotice)?.noticeId === 'B1' && withGrantApplication(maker, by('startup-jump', merged) as GrantNotice).app.noticeId === 'B1')
  const two = withGrantApplication(maker, by('rnd-open-transfer') as GrantNotice).record
  check('SE23 한 공고의 다른 갈래는 다른 건으로', applicationFor(two, by('rnd-open-together') as GrantNotice) === null && applicationFor(two, by('rnd-open-transfer') as GrantNotice) !== null)
  {
  // 독립 검토에서 나온 것 — 갈래가 둘인 공고 · 바뀐 마감 · 네 번째 건 · 기록에 적힌 말의 뜻
  const openRnd = real('B5', '2027년 중소기업 개방협력형 기술개발사업 시행계획 공고', { applyStart: '2026-12-28', applyEnd: '2027-02-15' })
  const both = withGrantApplication(two, by('rnd-open-together') as GrantNotice).record
  const first = buildDecisions(both, T, [openRnd]).filter((d) => d.effect.type === 'grant-join')
  const target = both.fundingApplications.find((x) => x.programName.includes('기술이전'))!
  const pick = first.find((d) => d.effect.type === 'grant-join' && d.effect.appId === target.id)
  const linked = pick ? withDecisionAnswer(both, pick, 'yes', [openRnd], `${T}T03:00:00.000Z`) : both
  const got = linked.fundingApplications.find((x) => x.id === target.id)!
  const rest = linked.fundingApplications.find((x) => x.id !== target.id)!
  check('SE23b [이 공고 맞아요] 는 물은 그 건에만 · 갈래 이름 · 갈래 마감은 그대로', got.noticeId === 'B5' && got.programName === target.programName && got.applyDueDate === '2027-02-01' && rest.noticeId === 'season:rnd-open-together' && rest.applyDueDate === '2027-02-15', [got, rest].map((x) => [x.programName, x.noticeId, x.applyDueDate]))
  check('SE23c 한 갈래를 이어도 다른 갈래는 계속 묻는다', buildDecisions(linked, T, [openRnd]).some((d) => d.effect.type === 'grant-join' && d.effect.appId === rest.id))
  const withReal = seasonNotices([openRnd], T)
  check('SE23d 진짜 공고가 있어도 두 갈래를 따로 준비한다', withGrantApplication(withGrantApplication(maker, by('rnd-open-transfer', withReal) as GrantNotice).record, by('rnd-open-together', withReal) as GrantNotice).record.fundingApplications.length === 2)
  const many = (['startup-jump', 'export-growth-1', 'automation', 'robot'] as const).reduce((r, k) => withGrantApplication(r, by(k) as GrantNotice).record, maker)
  check('SE19b 준비 중인 건이 넷이어도 공고가 나온 건을 묻는다', buildDecisions(many, T, [open]).some((d) => d.effect.type === 'grant-join'))
  const grow = (o: Partial<GrantNotice>, title = '2027년 수출성장패키지 1차 참여기업 모집 공고') => [real('B6', title, { applyStart: '2026-12-30', applyEnd: '2027-01-15', ...o })]
  const at = (list: GrantNotice[], t: string) => by('export-growth-1', seasonNotices(list, t))
  check('SE15b 진짜 공고의 마감이 당겨지거나 늘어나면 그 날짜로', at(grow({ applyEnd: '2027-01-12' }), '2027-01-08')?.applyEnd === '2027-01-12' && at(grow({ applyEnd: '2027-01-22' }), '2027-01-16')?.applyEnd === '2027-01-22' && at(grow({ applyEnd: '2027-01-12' }), '2027-01-13') === undefined)
  check('SE15c 2차 모집 공고의 날짜를 1차에 붙이지 않는다', at(grow({ applyStart: '2027-05-01', applyEnd: '2027-05-20' }, '2027년 수출성장패키지 2차 참여기업 모집 공고'), '2027-01-08')?.applyEnd === '2027-01-15')
  const said = (notes: string, re: RegExp) => titles({ ...again, industry: '기계 부품 제조', notes }).some((t) => re.test(t))
  check('SE9b 거래처 · 아는 분의 폐업으로 재도전 사업을 꺼내지 않는다', !said('주요 거래처가 폐업했다고 하심', /재도전|희망리턴/) && !said('친구분이 폐업 후 다시 창업하셨다고', /재도전|희망리턴/) && said('2019년에 첫 회사를 폐업했고 다시 창업하심', /재도전/))
  const exp = (notes: string) => seasonFor({ ...again, industry: '소프트웨어 개발 · 정보통신업', notes }, ns, T).some((m) => /온라인시장|수출기반|글로벌/.test(m.notice.title))
  check('SE9c 수출을 안 하신다는 말로 수출 사업을 꺼내지 않는다', !exp('해외 진출은 관심 없다고 함') && !exp('수출기업 아님') && !exp('예전에 수출하다 접음') && !exp('수출은 안 한대요') && exp('베트남 수출을 준비하신다고') && exp('수출 실적은 없지만 해외 판매를 하고 싶어 하심'))
  const blankSay = seasonSay(mk({ companyName: '주소없음', industry: '기계 부품 제조', establishedAt: '2022-05-10', employeeCount: '12' }), ns, T)
  check('SE36b 주소를 모르면 무엇을 여쭐지 말한다 — 업체 정보라고 하지 않는다', blankSay.every((x) => !/업체 정보/.test(x)), blankSay)
  const jump = seasonFor(mk({ companyName: '주소없음', industry: '기계 부품 제조', establishedAt: '2022-05-10', employeeCount: '12' }), ns, T).find((m) => m.notice.id === 'season:startup-jump')
  const jumpText = jump ? noticeMessage({ companyName: '주소없음', match: jump, sender: '홍길동' }) : ''
  check('SE26b 고객 문구도', !!jump && !/업체 정보/.test(jumpText), jumpText)
  const ai = seasonFor(mk({ companyName: '열두명', industry: '기계 부품 제조', businessAddress: '경기도 화성시', establishedAt: '2018-05-10', employeeCount: '12' }), ns, T).find((m) => m.notice.id === 'season:youth-ai-job')
  check('SE26c 대상이 10인 이상인 사업에 5명 이상이라고 쓰지 않는다', !!ai && !/5명 이상|999/.test(noticeMessage({ companyName: '열두명', match: ai, sender: '홍길동' })))
  }

  check('SE24 여는 날이 정해진 사업은 일정에 신청 시작으로', early.app.applyOpenDate === undefined && withGrantApplication(maker, { ...(by('region-engine') as GrantNotice), applyStart: '2099-01-11', applyEnd: '2099-01-22' }).app.applyOpenDate === '2099-01-11')

  // 문구
  const m = seasonFor(maker, ns, T)
  const say = (t: string) => noticeMessage({ companyName: maker.companyName, match: m.find((x) => x.notice.title === t)!, sender: '미래AI랩' })
  const s1 = say('창업중심대학 창업기업 지원')
  check('SE25 공고 전 문구 — 지금 신청할 수 있다고 하지 않고 날짜는 공고가 나오면', /곧 접수가 열리는/.test(s1) && /1 ~ 2월 공고 예정\(정확한 날짜는 공고가 나오면/.test(s1) && !/마감:|신청을 원하시면/.test(s1), s1)
  const s2 = say('5극3특 성장엔진 사업화 지원사업')
  check('SE26 여는 날 · 마감 시각 · 물어볼 것을 그대로', /1월 11일\(월\) ~ 1월 22일\(금\) 18:00/.test(s2) && /확인할 것: 회사 업종이 그 지역 주력산업인지/.test(s2) && /검토해 보실 만한/.test(s2), s2)
  check('SE27 문구에 판정 · 가능성 · 화면 말이 없다', [s1, s2].every((t) => !/조건 맞음|확인 필요|가능성|선정됩니다|눌러|★|모듈/.test(t)))

  // 일정표 · 다시 도전
  const failed = lastFail
  const rows = seasonRows(failed, ns, T)
  check('SE28 작년에 떨어진 사업이 맨 앞', rows[0].again && rows[0].match.notice.title === '창업도약패키지', rows.slice(0, 2).map((x) => x.match.notice.title))
  const plan = buildYearPlan(failed, [], [], T, rows.map((x) => x.match))
  const se = plan.months.flatMap((x) => x.items).filter((x) => x.id.startsWith('se:'))
  check('SE29 1년 일정표 — 많아야 넷 · 달만 아는 것은 확인 · 다시 도전 · 같은 사업의 짐작 줄은 없다', se.length === 4 && se.some((x) => x.title.startsWith('창업도약패키지') && x.detail.includes('다시 도전')) && se.filter((x) => !x.date).every((x) => x.approx) && !plan.months.flatMap((x) => x.items).some((x) => x.id === 'ra:f1'), se.map((x) => x.title))

  // 오늘 · 말
  const clients = grantClients([maker, cafe, { ...maker, id: 'p', companyName: '잠재', status: 'waiting' } as ClientOpsRecord], T)
  const due = seasonDue(clients, ns, [], T)
  check('SE30 오늘 칩 — 2주 안에 마감 · 접수가 시작되는 사업이 있는 계약 고객만', due.length === 1 && due[0] === maker.id, due)
  check('SE31 이미 알린 업체 · 공고는 세지 않는다', seasonDue(clients, ns, [{ clientId: maker.id, noticeIds: ns.map((n) => n.id) }], T).length === 0)
  check('SE32 사업마다 맞는 업체 — 계약 고객 먼저', (seasonReach(clients, ns, T).get('season:robot') ?? []).map((x) => x.client.record.companyName).join('|') === '다움에너지(주)|잠재')
  const named = [{ id: maker.id, companyName: maker.companyName }]
  const q = (t: string) => grantsAsk(t, named as never)
  check('SE33 말 — 곧 열리는 · 미리 준비할 사업을 묻는 말만', q('곧 열리는 지원사업 뭐 있어')?.soon === true && q('다움에너지 미리 준비할 지원사업 뭐 있어')?.clientId === maker.id && q('다움에너지 미리 준비할 지원사업 뭐 있어')?.soon === true && !q('다움에너지에 맞는 지원사업 뭐 있어')?.soon)
  const one = runGrantsAsk(q('다움에너지 미리 준비할 지원사업 뭐 있어')!, [maker], [], T)
  const all = runGrantsAsk(q('곧 열리는 지원사업 뭐 있어')!, [maker, cafe], [], T)
  check('SE34 한 장 — 받아 둔 공고가 없어도 답한다 · 업체 화면과 같은 수', one.ok && one.title.includes(`${seasonRows(maker, ns, T).length}개`) && one.rows.length === 5 && all.ok && /말씀드릴 업체 2곳/.test(all.title), [one.title, all.title])

  // D-1095 만나서 · 글 · 찾기 화면
  const talk = seasonSay(failed, ns, T)
  check('SE35 만나서 할 말 — 작년에 떨어진 사업 먼저 · 둘까지 · 장담 · 금액 0', talk.length === 2 && talk[0] === "'창업도약패키지'가 이번 달에 공고가 나올 예정이에요. 지난해에 도전하셨던 사업이라, 이번에는 일찍 준비해 보시면 좋겠어요." && talk.every((x) => !/선정|가능성|만\s*원|억/.test(x)), talk)
  const jan = seasonSay(maker, ns, '2027-01-12')
  check('SE36 마감이 가까운 사업은 마감일로 · 물어볼 것은 말로', jan.some((x) => /^'[^']+'(?:이|가) 1월 (?:15|21|22)일에 마감돼요\. .+만 알려 주시면 준비를 시작할 수 있어요\.$/.test(x)), jan)
  const mine = withGrantApplication(maker, by('region-engine') as GrantNotice).record
  check('SE37 이미 준비 중인 사업은 다시 꺼내지 않는다', !seasonSay(mine, ns, T).some((x) => x.includes('5극3특')), seasonSay(mine, ns, T))
  const pick = profileFromQuery('s=경기&i=제조&y=3-7')
  const q0 = { ...maker, businessAddress: '', employeeCount: '' }
  const found = seasonForProfile({ ...profileOfRecord(q0, T), sido: '경기', city: '' }, ns, T)
  check('SE38 찾기 화면 — 고른 조건만으로 · 업종 · 업력을 안 고르면 없음 · 폐업 · 수출 이야기를 먼저 꺼내지 않음', found.length > 2 && !found.some((m) => /재도전|희망리턴|글로벌 강소/.test(m.notice.title)) && seasonForProfile({ ...pick, industry: '' }, ns, T).length === 0 && seasonForProfile({ ...pick, years: null }, ns, T).length === 0, found.map((m) => m.notice.title))
  const above = [{ ...found[0], notice: { ...other, id: 'B1' } }]
  check('SE39 위에 이미 있는 공고는 아래에 또 보이지 않는다', seasonBeside(maker, [open, soon, other], above, T).every((x) => x.match.notice.realId !== 'B1' && x.match.notice.id !== 'B1'))

  const s0 = newsOfTopic('2027년 상반기 정부지원사업 일정', T)
  check('SE40 글 주제 — 마감이 지난 줄은 빠진다 · 달라진 것 목록에는 없다', s0?.lines.length === 4 && newsOfTopic('2027년 상반기 정부지원사업 일정', '2027-01-16')?.lines.length === 3 && !newsNow(T).some((n) => n.id === 'support') && newsTopics(T, ['gov_money'])[1].id === 'support', s0?.lines)
  // 글에 쓰는 날짜가 표와 다르면 고객마다 다른 날을 말하게 된다
  const x = (k: string) => SEASON_PROGRAMS.find((p) => p.key === k)
  check('SE41 글의 날짜 = 표의 날짜', x('export-growth-1')?.to === '2027-01-15' && x('robot')?.to === '2027-01-21' && x('automation')?.to === '2027-01-21' && x('startup-early')?.month === '2027-01' && !x('startup-early')?.monthTo && x('startup-jump')?.month === '2027-01' && !x('startup-jump')?.monthTo && x('rnd-startup')?.month === '2027-04', SEASON_PROGRAMS.map((p) => p.key))
}
