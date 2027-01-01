/** 소상공인 정책자금 2027년 공고(제2026-705호) — 공고 문장 하나에 경우 하나. tools.test.ts 가 부른다 */
import { DEFAULT_INPUT, runDiagnosis } from '../policyFunding/diagnosis'
import { buildProfile } from '../policyFunding/engine/knowledgeEngine'
import { excludedIn } from '../policyFunding/kosme/judge'
import { judgeSemas, semasFirstOpen, semasInYear, semasNowText, semasOfficesOf, semasOpenText, semasWait } from '../policyFunding/semas/judge'
import { SEMAS_EXCLUDED, SEMAS_FUNDS, SEMAS_OFFICES, SEMAS_RULES } from '../policyFunding/semas/notice2027'
import type { DiagnosisInput } from '../policyFunding/types'
import type { FundingApplication } from '../../types/clientOps'

type Check = (name: string, ok: boolean, detail?: string) => void

export function semasCases(check: Check): void {
  const OK: Partial<DiagnosisInput> = { businessType: '개인사업자', industry: '카페', employees: '1~4명', years: '1~3년', taxArrears: '없음', insuranceArrears: '없음' }
  const j = (p: Partial<DiagnosisInput>) => judgeSemas(buildProfile({ ...DEFAULT_INPUT, ...OK, ...p }))
  const keys = (x: ReturnType<typeof j>) => x.fits.map((f) => `${f.fund.key}:${f.state}`).join()
  const show = (x: ReturnType<typeof j>) => JSON.stringify({ s: x.state, l: x.line, k: keys(x), c: x.checks, st: x.stops.map((v) => v.rule + v.text) })

  const up = j({ thisYearTrend: '전년보다 증가' })
  check('소상공인 2027: 매출이 늘어난 카페 → 성장촉진자금 · 개업일 조건은 안내자료에서', up.state === 'open' && keys(up).startsWith('growth:fit') && up.line === '성장촉진자금 조건에 맞아요' && up.checks.some((c) => c.includes('개업일')), show(up))
  const flat = j({})
  check('소상공인 2027: 늘었는지 모르면 맞다고 하지 않고 확인', flat.state === 'check' && keys(flat).startsWith('growth:maybe') && /늘었으면/.test(flat.line), show(flat))
  const low = j({ creditBand: '700점대' })
  check('소상공인 2027: 신용 700점대 → 신용취약소상공인자금 · 교육 먼저', low.state === 'open' && keys(low).includes('weak:fit') && low.checks.some((c) => c.includes('신용관리교육')), show(low))
  const mid = j({ creditBand: '800점대' })
  check('소상공인 2027: 800점대는 839점을 확인', mid.fits.some((f) => f.fund.key === 'weak' && f.state === 'maybe' && f.why.includes('839')), show(mid))
  const n839 = j({ creditBand: '800점대', niceScore: 839 })
  const n840 = j({ creditBand: '800점대', niceScore: 840, secondFinance: '많음' })
  check('소상공인 2027: 점수를 알면 그 점수로 — 839점 맞음 · 840점 아님(대환 919점 이하는 확인)', keys(n839).includes('weak:fit') && !keys(n840).includes('weak') && keys(n840).includes('swap:maybe') && !keys(j({ niceScore: 920, creditBand: '900점 이상', secondFinance: '많음' })).includes('swap'), show(n839) + show(n840))
  const high = j({ creditBand: '900점 이상' })
  check('소상공인 2027: 900점 이상은 신용취약 자금을 말하지 않음', !keys(high).includes('weak'), show(high))
  const neu = j({ years: '1년 미만', creditBand: '600점대' })
  check('소상공인 2027: 1년 미만 — 90일이 지났는지 확인 · 성장촉진은 말하지 않음(견줄 지난해가 없음)', neu.fits.some((f) => f.fund.key === 'weak' && f.state === 'maybe' && f.why.includes('90일')) && !keys(neu).includes('growth'), show(neu))
  const down = j({ thisYearTrend: '감소' })
  check('소상공인 2027: 매출이 줄었으면 일시적경영애로(15% 확인) · 성장촉진은 빼고', keys(down).includes('hard:maybe') && !keys(down).includes('growth') && down.fits.some((f) => f.why.includes('15%')), show(down))
  const swap = j({ workingCapitalUse: '고금리 대환' })
  check('소상공인 2027: 고금리 대환 → 대환대출(2025년까지 받은 7% 이상)', swap.fits.some((f) => f.fund.key === 'swap' && f.state === 'maybe' && f.why.includes('7%')), show(swap))
  const again = j({ debtRelief: '신용회복' })
  check('소상공인 2027: 신용회복 → 재도전특별자금 확인(막지 않음)', again.state !== 'closed' && keys(again).includes('again:maybe'), show(again))
  check('소상공인 2027: 이자 지원은 3월 공고 — 조건을 지어내지 않음', flat.fits.some((f) => f.fund.key === 'interest' && f.why.includes('3월')) && SEMAS_FUNDS.interest.limit.includes('공고 전'), show(flat))

  // 소상공인인지
  check('소상공인 2027: 카페 5~9명 · 10명 이상 → 소상공인이 아님(말하지 않음)', j({ employees: '5~9명' }).state === 'none' && j({ employees: '10명 이상' }).state === 'none')
  const make = j({ industry: '금속가공 제조', employees: '5~9명', thisYearTrend: '전년보다 증가' })
  check('소상공인 2027: 제조업은 10명 미만까지', make.state === 'open', show(make))
  const unk = j({ employeesAssumed: '1~4명', creditBand: '700점대' })
  check('소상공인 2027: 직원 수를 모르면 단정하지 않고 확인', unk.state === 'check' && unk.fits.every((f) => f.state === 'maybe') && unk.line.includes('직원 수 확인'), show(unk))

  // 막히는 것
  const tax = j({ taxArrears: '있음' })
  check('소상공인 2027: 세금 체납 ① · 유예는 예외', tax.state === 'closed' && tax.stops[0].rule === '①' && !!tax.stops[0].except && tax.line.startsWith('소상공인 자금'), show(tax))
  const bk = j({ debtRelief: '파산', recentDelinquency: '있음' })
  check('소상공인 2027: 파산 · 연체는 정보가 남아 있는지 확인(막지 않음)', bk.state !== 'closed' && bk.checks.filter((c) => c.includes('신용정보원')).length === 2, show(bk))
  const EX: [string, string | null, boolean?][] = [
    ['약국', '약국', true],
    ['한의원', '보건업', true],
    ['동물병원', '수의업', true],
    ['세무사 사무소', '법무 · 회계 · 세무', true],
    ['관세사 사무소', '통관 · 감정평가', true],
    ['상가 임대업', '부동산업', true],
    ['공유오피스', null],
    ['건물관리업', null],
    ['유흥주점', '유흥주점', true],
    ['호프집', null],
    ['주류 소매', null],
    ['인테리어', null],
    ['보습학원', null],
    ['의료기기 도매', null],
    ['분식점', null],
    ['미용실', null],
  ]
  for (const [ind, label, sure] of EX) {
    const got = excludedIn(SEMAS_EXCLUDED, ind)
    check(`소상공인 2027 제외 업종: ${ind} → ${label ?? '제외 아님'}`, (got?.rule.label ?? null) === label && (!label || got?.sure === (sure ?? true)), JSON.stringify(got))
  }
  const ph = j({ industry: '약국' })
  check('소상공인 2027: 약국은 대상이 아님 · 번호 ⑥', ph.state === 'closed' && ph.stops[0].rule === '⑥' && ph.line.includes('약국'), show(ph))

  // 접수하는 날
  check('소상공인 2027: 접수 — 열리기 전 · 그날 · 열흘 뒤 · 한참 뒤', semasOpenText(SEMAS_FUNDS.growth, '2027-01-04') === '1/26부터' && semasOpenText(SEMAS_FUNDS.growth, '2027-01-26') === '1/26에 열렸어요' && semasOpenText(SEMAS_FUNDS.growth, '2027-02-05') === '1/26에 열렸어요' && semasOpenText(SEMAS_FUNDS.growth, '2027-02-06') === '' && semasOpenText(SEMAS_FUNDS.interest, '2027-01-04') === '3월 공고')
  const both = j({ thisYearTrend: '전년보다 증가', creditBand: '700점대' })
  check('소상공인 2027: 맞는 자금이 둘이면 먼저 열리는 것부터 · 지나면 다음 것', semasFirstOpen(both, '2027-01-04')?.fund.key === 'weak' && semasFirstOpen(both, '2027-01-12')?.fund.key === 'growth' && semasNowText(both, '2027-01-04') === '신용취약소상공인자금 접수 1/11부터' && semasNowText(flat, '2027-01-04') === '', JSON.stringify([semasFirstOpen(both, '2027-01-04'), semasNowText(both, '2027-01-04')]))
  check('소상공인 2027: 이 표는 2027년만(공고일 전 · 다음 해에는 말하지 않음)', semasInYear('2027-01-01') && semasInYear('2026-12-29') && !semasInYear('2026-12-28') && !semasInYear('2028-01-01'))

  // 맡는 곳
  const O: [string, string][] = [
    ['서울특별시 마포구 월드컵로 1', '서울서대문센터'],
    ['부산광역시 강서구 명지로 1', '부산북부센터'],
    ['경기도 화성시 동탄대로 1', '화성센터'],
    ['경기도 수원시 영통구 반달로 87', '수원센터'],
    ['인천광역시 서구 청라로 1', '인천북부센터'],
    ['인천광역시 제물포구 인중로 1', '인천남부센터'],
    ['세종특별자치시 한누리대로 1', '세종센터'],
    ['전남광주통합특별시 북구 첨단과기로 1', '광주북부센터'],
    ['전라남도 목포시 영산로 1', '목포센터'],
    ['경상남도 고성군 고성읍 1', '통영센터'],
    ['강원특별자치도 고성군 간성읍 1', '속초센터'],
    ['제주특별자치도 서귀포시 중앙로 1', '서귀포센터'],
  ]
  for (const [addr, want] of O) check(`소상공인 2027 맡는 곳: ${addr.slice(0, 16)} → ${want}`, semasOfficesOf(addr).join() === want, semasOfficesOf(addr).join())
  check('소상공인 2027: 지역센터 80곳 · 주소를 모르면 말하지 않음', SEMAS_OFFICES.length === 80 && semasOfficesOf('').length === 0 && semasOfficesOf('서울특별시').length === 0, String(SEMAS_OFFICES.length))

  // ⑧ 6개월 — 2026년 공고에 있던 '같은 해' 가 빠져 작년 하반기 결과도 걸린다
  const app = (over: Partial<FundingApplication>): FundingApplication => ({ id: 'a', programName: '소상공인 정책자금', institution: '소상공인시장진흥공단', status: 'rejected', applyDueDate: '', submittedAt: '2026-10-01', resultAt: '2026-11-10', requestedAmount: null, approvedAmount: null, note: '', createdAt: '', updatedAt: '', ...over }) as FundingApplication
  check('소상공인 2027 ⑧: 작년 11/10 부결 → 여섯 달이 지난 5/11부터 · 은행 자금은 상관없음', semasWait({ fundingApplications: [app({})] }, '2027-01-04').includes('5/11부터') && semasWait({ fundingApplications: [app({})] }, '2027-01-04').includes('은행'), semasWait({ fundingApplications: [app({})] }, '2027-01-04'))
  check('소상공인 2027 ⑧: 6개월이 지났거나 · 중진공 건이면 말하지 않음', semasWait({ fundingApplications: [app({ resultAt: '2026-07-03' })] }, '2027-01-04') === '' && semasWait({ fundingApplications: [app({ programName: '창업기업자금', institution: '중소벤처기업진흥공단' })] }, '2027-01-04') === '' && semasWait(null, '2027-01-04') === '')
  check('소상공인 2027 ⑧: 8/31 결과 + 6개월 = 2/28(없는 날은 그 달 끝날)이 지난 3/1부터', semasWait({ fundingApplications: [app({ resultAt: '2026-08-31' })] }, '2027-01-04').includes('3/1부터'), semasWait({ fundingApplications: [app({ resultAt: '2026-08-31' })] }, '2027-01-04'))

  // ⑦ 5년 안에 3번 '이상'(4쪽) — 경영안정 · 위기대응으로 받은 것은 세지 않는다
  const paid = (id: string, on: string, programName = '소진공 성장기반자금') => app({ id, programName, status: 'selected', executedAmount: 5e7, executedAt: on, resultAt: on, submittedAt: on })
  const three = [paid('1', '2023-03-01'), paid('2', '2024-03-01'), paid('3', '2025-03-01')]
  check('소상공인 2027 ⑦: 딱 3번 받은 곳도 예외를 확인 · 두 번 + 대환이면 말하지 않음', semasWait({ fundingApplications: three }, '2027-01-04').includes('3번') && semasWait({ fundingApplications: [three[0], three[1], paid('3', '2025-03-01', '소진공 대환대출')] }, '2027-01-04') === '', semasWait({ fundingApplications: three }, '2027-01-04'))
  check('소상공인 2027 ⑦: 기준표 글도 3번 이상', SEMAS_RULES.find((r) => r.no === '⑦')?.text.includes('3번 이상') === true)

  // 성장촉진은 '전년 대비 매출액 또는 고용인원'(6쪽)
  const mixed = j({ revenueTrend3y: '증가', thisYearTrend: '감소' })
  check('소상공인 2027: 3년 흐름은 늘었어도 올해 줄었으면 맞는다고 하지 않음', mixed.state === 'check' && keys(mixed).includes('growth:maybe') && keys(mixed).includes('hard:maybe'), show(mixed))
  const profit = j({ bonusItems: ['매출 또는 영업이익 10% 이상 증가'] })
  check('소상공인 2027: 영업이익만 늘어난 것은 성장촉진의 까닭이 아니다', profit.state === 'check' && profit.fits[0].why.includes('영업이익은 안 봐요'), show(profit))

  // ② 신용정보 · ⑥ 부동산 중개
  check('소상공인 2027 ②: 신용회복 · 회생 · 연체 → 정보가 남아 있는지부터(맞는다고 하지 않음)', (['신용회복', '회생'] as const).every((d) => j({ debtRelief: d, thisYearTrend: '전년보다 증가', creditBand: '600점대' }).state === 'check') && j({ recentDelinquency: '있음', thisYearTrend: '전년보다 증가' }).line.includes('신용정보원'), show(j({ debtRelief: '신용회복', thisYearTrend: '전년보다 증가' })))
  for (const ind of ['부동산중개업', '공인중개사사무소', '아파트 분양대행']) {
    const b = j({ industry: ind })
    check(`소상공인 2027 ⑥: ${ind} → 막지 않고 한곳에서 6개월인지 확인(14쪽)`, b.state !== 'closed' && b.checks.some((c) => c.includes('6개월')), show(b))
  }
  check('소상공인 2027: 경기 가평군 → 구리센터(18쪽)', semasOfficesOf('경기도 가평군 가평읍 1').join() === '구리센터')

  // 진단 결과에 실린다 · 추천 기관 순서
  const d = runDiagnosis({ ...DEFAULT_INPUT, ...OK, industry: '약국' } as DiagnosisInput)
  check('소상공인 2027: 약국은 추천 기관 3곳에서 소진공이 빠지고 까닭은 공고 글로', d.semas?.state === 'closed' && !d.agencies.some((a) => a.name === '소상공인시장진흥공단') && (d.deprioritized ?? []).some((x) => x.name === '소상공인시장진흥공단' && x.reason.includes('약국')), JSON.stringify([d.agencies.map((a) => a.name), d.deprioritized]))
  const t = runDiagnosis({ ...DEFAULT_INPUT, ...OK, thisYearTrend: '전년보다 증가' } as DiagnosisInput)
  check('소상공인 2027: 세부 자금에 없어진 이름이 없다 · 성장촉진자금', (t.specialTracks ?? []).some((x) => x.name === '성장촉진자금') && !JSON.stringify(t).match(/혁신성장촉진|일반경영안정|스마트 자금/), (t.specialTracks ?? []).map((x) => x.name).join())
}
