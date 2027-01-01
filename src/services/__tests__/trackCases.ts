/** D-1099 함께한 결과 — 기록에서 센 것만 · 이름 0 · 고른 것만(후기 묶음에서 돌린다) */
import type { ClientOpsRecord, FundingApplication } from '../../types/clientOps'
import { BUILTIN_SERVICES, registerCustomServices } from '../../content/clientOpsCatalog'
import { normalizeClientOps } from '../clientOpsService'
import { RESULTS_MAX, pickTrack, trackFactLine, trackItems, withTrackFact } from '../trackRecord'
import { buildOfferDoc, offerKakao, savedOffer, withOfferSheet } from '../offerSheet'
import { normalizeBrand } from '../brandProfile'

const AT = '2026-10-01T00:00:00.000Z'
const app = (id: string, over: Partial<FundingApplication>): FundingApplication => ({ id, programName: '초기창업패키지', institution: '', status: 'selected', applyDueDate: '', submittedAt: null, resultAt: null, requestedAmount: null, approvedAmount: null, note: '', noticeId: 'n', docs: [], createdAt: AT, updatedAt: AT, ...over })
const c = (id: string, name: string, o: Record<string, unknown> = {}): ClientOpsRecord => normalizeClientOps({ id, companyName: name, representativeName: '정한솔', status: 'active', createdAt: AT, updatedAt: AT, businessAddress: '경기도 화성시 동탄대로 1', industry: '금속가공 제조업', employeeCount: '18명', ...o } as never)
const done = (key: string) => ({ services: { [key]: { status: 'done', completedAt: '2026-11-01', updatedAt: AT } } })

export function runTrack(check: (name: string, ok: boolean, detail?: unknown) => void): void {
  const loan = (n: number, over: Partial<FundingApplication> = {}) => app(`l${n}`, { programName: '중진공 창업기업지원자금', noticeId: undefined, docs: undefined, executedAmount: n * 10_000_000, executedAt: '2026-11-10', ...over })
  const all = [
    c('a', '한솔테크', { fundingApplications: [app('a1', {}), app('a2', { programName: '수출바우처' }), app('a3', { status: 'rejected' })], ...done('venture') }),
    c('b', '가람정밀', { fundingApplications: [app('b1', {}), loan(10)], services: { policyFund: { status: 'done', completedAt: '2026-11-11', updatedAt: AT } } }),
    c('d', '다움식품', { industry: '식품 제조업', businessAddress: '전라북도 익산시 1', fundingApplications: [loan(5)], ...done('venture') }),
    c('e', '푸른유통', { industry: '도매업', businessAddress: '서울 강남구 1', fundingApplications: [loan(3, { executedAmount: null, executedAt: null })] }),
    c('z', '보관상사', { archivedAt: AT, fundingApplications: [app('z1', {})] }),
  ]
  const lead = c('lead', '새나라금속', { status: 'lead' })
  const items = trackItems([...all, lead], { for: lead, works: ['벤처기업 인증'] })
  const txt = (k: string) => items.find((x) => x.key === k)?.text ?? ''
  check('TR1 지원사업 선정 — 선정된 것만 · 회사 수와 건수 · 보관한 업체는 빼고', txt('grant') === '정부 지원사업 선정 — 함께한 회사 2곳 · 3건', items)
  check('TR2 정책자금 — 실제로 들어온 것만(승인만 된 곳은 세지 않는다)', txt('loan') === '정책자금 · 보증 — 함께한 회사 2곳', txt('loan'))
  check('TR3 돈의 합은 세 회사가 넘을 때만', !items.some((x) => x.key === 'money') && /함께한 회사 3곳이 받은 지원금 · 자금을 더하면 1억 9,000만원/.test(trackItems([...all, c('f', '보람', { fundingApplications: [loan(4)] })]).find((x) => x.key === 'money')?.text ?? ''), items.map((x) => x.key))
  const works = items.filter((x) => x.key.startsWith('work:')).map((x) => x.text)
  check('TR4 마친 일 — 벤처인증 2곳 · 자금으로 이미 센 정책자금 업무는 두 번 세지 않는다', works.length === 1 && /벤처.*함께한 회사 2곳/.test(works[0]), works)
  const cases = items.filter((x) => x.key.startsWith('case:'))
  check('TR5 비슷한 회사 — 같은 업종 · 같은 일 · 가까운 곳부터 · 시 · 도와 규모대까지만', cases[0]?.key === 'case:a' && /^경기 금속가공 제조업 회사\(직원 10명대\) — 정부 지원사업 선정 · 벤처/.test(cases[0].text) && !cases.some((x) => x.key === 'case:e'), cases)
  check('TR6 나가는 글에 회사 · 사람 · 사업 이름 · 시군구 0(이 화면에만 보이는 이름은 따로)', !/한솔|가람|다움|푸른|정한솔|화성|패키지|바우처|2026/.test(items.map((x) => x.text).join(' ')) && cases[0].only === '한솔테크', items.map((x) => x.text))
  check('TR7 제안을 받는 그 업체 자신은 세지 않는다', !trackItems(all, { for: all[0] }).some((x) => x.key === 'case:a') && /1곳/.test(trackItems(all, { for: all[0] }).find((x) => x.key === 'grant')?.text ?? ''))
  check('TR8 기록이 없으면 아무것도', trackItems([lead]).length === 0 && trackFactLine([lead], '2027-01-01') === '')
  const named = trackItems([...all, c('g', '보람상사', { services: { custom_x: { status: 'done', completedAt: '2026-11-01', updatedAt: AT } } })])
  check('TR9 이름을 모르는 업무 항목 · 열쇠는 보이지 않는다', !named.some((x) => /custom/.test(x.text)), named.map((x) => x.text))

  const input = { heard: [], lines: [{ name: '벤처기업 인증', scope: '', fee: 300 }], terms: '', results: ['grant', 'case:a', '없는것'] }
  const saved = withOfferSheet(lead, input)
  const again = normalizeClientOps(JSON.parse(JSON.stringify(saved)))
  const keys = savedOffer(again)?.results
  check('TR10 제안에는 열쇠만 남는다 · 다시 읽어도', keys?.join() === 'grant,case:a,없는것' && !JSON.stringify(savedOffer(again)).includes('2곳'), savedOffer(again))
  check('TR11 결과만 바꿔도 저장된다', withOfferSheet(saved, { ...input, results: [] }) !== saved)
  const lines = pickTrack(items, keys).map((x) => x.text)
  const doc = buildOfferDoc(again, input, '2027-01-01', { line: '이민수', phone: '', intro: '' }, [], lines)
  check('TR12 종이 · 카톡 글에 고른 것만 · 약속하지 않는다는 줄은 그대로', doc.results.length === 2 && /■ 지금까지 함께한 결과\n- 정부 지원사업 선정 — 함께한 회사 2곳/.test(offerKakao(doc)) && /미리 약속드리지 않습니다/.test(offerKakao(doc)), offerKakao(doc))
  check('TR13 안 골랐으면 칸도 없다', !/함께한 결과/.test(offerKakao(buildOfferDoc(again, { ...input, results: [] }, '2027-01-01', { line: '', phone: '', intro: '' }))))
  const undone = all.map((x) => (x.id === 'a' ? { ...x, fundingApplications: [], services: {} } : x)) as ClientOpsRecord[]
  check('TR14 그 사이 되돌렸으면 다시 센 숫자로 · 없어진 회사는 빠진다', pickTrack(trackItems([...undone, lead], { for: lead, works: ['벤처기업 인증'] }), keys).map((x) => x.text).join('|') === '정부 지원사업 선정 — 함께한 회사 1곳', keys)
  check('TR15 다섯 줄까지', pickTrack(Array.from({ length: 9 }, (_, i) => ({ key: `k${i}`, text: '' })), Array.from({ length: 9 }, (_, i) => `k${i}`)).length === RESULTS_MAX)

  // 다른 회사가 늘어 차례가 밀려도 고른 것은 남는다
  const four = [1, 2, 3, 4].map((i) => c(`k${i}`, `회사${i}상사`, { fundingApplications: [app(`a${i}`, {})] }))
  const more = c('k5', '새로산업', { fundingApplications: [app('a5', {})], ...done('venture') })
  const crowd = trackItems([...four, more, lead], { for: lead, keep: ['case:k4', 'grant'] })
  check('TR18 고른 회사가 차례에서 밀려도 종이에서 빠지지 않는다', pickTrack(crowd, ['case:k4', 'grant']).length === 2 && !trackItems([...four, more, lead], { for: lead }).some((x) => x.key === 'case:k4'), crowd.map((x) => x.key))

  // D-1102 받은 고용지원금 — 모듈에서 [수령 확인] 한 회차
  const got = (n: number, name = '청년일자리도약장려금') => ({ paid: [{ programName: name, who: 'w1', date: '2026-09-30', amount: n }] })
  const hired = trackItems([...all, lead], { for: lead, works: ['고용지원금'], subsidy: new Map([['a', got(3_600_000)], ['e', got(7_200_000)], ['z', got(1_000_000)]]) })
  const pick = (list: typeof items, k: string) => list.find((x) => x.key === k)?.text ?? ''
  check('TR19 고용지원금 — 실제로 받은 회사만 · 보관한 업체는 빼고 · 금액 · 이름 0', pick(hired, 'subsidy') === '고용지원금 — 함께한 회사 2곳' && !items.some((x) => x.key === 'subsidy') && !/청년|360|[만\d]원/.test(pick(hired, 'subsidy')), hired.map((x) => x.text))
  check('TR19b 비슷한 회사 줄에도 · 돈의 합에도(세 회사가 넘으면)', /고용지원금/.test(pick(hired, 'case:a')) && /함께한 회사 4곳이 받은 지원금 · 자금을 더하면 1억 6,080만원/.test(pick(hired, 'money')), hired.map((x) => x.text))
  const both = [c('h', '하나상사', { fundingApplications: [app('h1', { programName: '청년일자리도약장려금(2026)', executedAmount: 3_600_000, executedAt: '2026-09-30' })] }), ...[2, 3].map((i) => c(`h${i}`, `두리${i}`, { fundingApplications: [app(`h${i}`, { programName: '수출바우처', executedAmount: 10_000_000, executedAt: '2026-09-30' })] }))]
  check('TR19c 신청 건으로도 적은 같은 지원금의 돈은 두 번 더하지 않는다', /더하면 2,360만원/.test(pick(trackItems(both, { subsidy: new Map([['h', got(3_600_000)]]) }), 'money')), trackItems(both, { subsidy: new Map([['h', got(3_600_000)]]) }).map((x) => x.text))
  const worked = [c('i', '미래정공', { services: { employmentSubsidy: { status: 'done', completedAt: '2026-11-01', updatedAt: AT }, subsidy: { status: 'done', completedAt: '2026-11-01', updatedAt: AT } } })]
  check('TR19d 고용지원금 업무를 마친 것과 두 줄로 세지 않는다', trackItems(worked, { subsidy: new Map([['i', got(3_600_000)]]) }).filter((x) => /고용지원금/.test(x.text)).length === 1, trackItems(worked, { subsidy: new Map([['i', got(3_600_000)]]) }).map((x) => x.text))
  // 직접 만든 업무 '고용지원금' 을 마친 세 곳 가운데 한 곳만 수령 확인 — 두 줄('1곳 · 2곳')로 나가지 않게
  registerCustomServices([{ ...BUILTIN_SERVICES[0], key: 'custom_hire' as never, label: '고용지원금', shortLabel: '고용지원금' }])
  const three = [1, 2, 3].map((i) => c(`w${i}`, `온새${i}산업`, { services: { custom_hire: { status: 'done', completedAt: '2026-11-01', updatedAt: AT } } }))
  const some = new Map([['w1', got(3_600_000)]])
  check('TR19f 마친 곳과 받은 곳을 한 줄로', /고용지원금 3곳/.test(trackFactLine(three, '2027-01-01', some)) && (trackFactLine(three, '2027-01-01', some).match(/고용지원금/g) ?? []).length === 1, trackFactLine(three, '2027-01-01', some))
  check('TR19g 예전에 고른 업무 줄은 합친 줄로 이어진다', pickTrack(trackItems(three, { subsidy: some }), ['work:고용지원금', 'subsidy']).map((x) => x.key).join() === 'subsidy')
  registerCustomServices([])
  const vague = [c('v1', '나래공업', { fundingApplications: [app('v1', { programName: '고용지원금', executedAmount: 7_200_000, executedAt: '2026-09-30' })] }), ...[2, 3].map((i) => c(`v${i}`, `나래${i}`, { fundingApplications: [loan(1, { id: `vl${i}` })] }))]
  const vg = trackItems(vague, { subsidy: new Map([['v1', got(7_200_000)]]) })
  check("TR19h 신청 건 이름이 '고용지원금' 이어도 같은 돈은 한 번 · 정부 지원사업 선정으로는 세지 않는다", /더하면 2,720만원/.test(pick(vg, 'money')) && !vg.some((x) => x.key === 'grant') && /1곳/.test(pick(vg, 'subsidy')), vg.map((x) => x.text))
  check('TR19e 확인된 사실 한 줄에도', /고용지원금 1곳/.test(trackFactLine(all, '2027-01-01', new Map([['a', got(3_600_000)]]))), trackFactLine(all, '2027-01-01', new Map([['a', got(3_600_000)]])))

  const fact = trackFactLine(all, '2027-01-01')
  check('TR16 확인된 사실 한 줄 — 오늘 기준 · 이름 · 돈 0', /^2027년 1월까지 기록 기준 — 정부 지원사업 선정 2곳 · 3건, 정책자금 · 보증 2곳, 벤처.* 2곳$/.test(fact), fact)
  const twice = withTrackFact(withTrackFact('경력 7년', fact), fact.replace('1월', '3월'))
  check('TR17 다시 넣으면 그 줄만 바뀐다 · 적어 둔 것은 그대로 · 칸에 들어간다', twice === `경력 7년\n${fact.replace('1월', '3월')}` && normalizeBrand({ facts: twice }).facts === twice, twice)
}
