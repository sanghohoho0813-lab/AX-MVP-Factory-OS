/**
 * D-321 계산 기준표 — OS 가 계산에 쓰는 세율 · 공제 · 단가를 한 화면에.
 *
 * 숫자를 여기 따로 적지 않는다 — 계산기 · 모듈이 실제로 쓰는 상수와 함수에서 읽는다(바꾸면 기준표도 같이 바뀐다).
 * D-341 세금 계산기(01~09)는 세무사 검토본 그대로다(대표 지시 — 계산식을 바꾸지 않는다). 세금 칸은 그 계산기가 쓰는 값을 보여 줄 뿐이다.
 * 기준 연도 · 조문 이름은 사람이 읽는 꼬리표다. 규칙 계산이며 AI 가 아니다.
 */
import { CONV_DED9, INC9_BRACKETS, S_RATE, SERVICE_DED9, corpTaxLocal, corpTaxNational, defaultValues, calculatorOf, giftDeduction, inheritGiftTax, oldBracketTax } from './taxCalc'
import { SME_2026, defaultTaxUnits } from '../tools/employment/lib/taxCredit'
import { RATES_2026, RATES_2027 } from '../tools/employment/lib/payroll'
import { MIN_WAGE_TABLE } from '../tools/employment/lib/constants'
import { DEFAULT_PROGRAMS, programForRegion } from '../tools/employment/lib/programs'
import { CLAIM_RULES, CLAIM_RULES_CHECKED_ON } from '../tools/employment/lib/claimRules'
import { VENTURE_STARTUP_RATE, startupRates } from '../tools/startupTax/lib/rules'
import { ZONE27_RATES, ZONE27_SOURCE } from '../tools/startupTax/lib/zones'
import { CATEGORY_RATES } from '../tools/labcare/lib/taxCredit'

export interface BasisRow {
  label: string
  value: string
}
export interface BasisSection {
  id: string
  title: string
  /** 기준 — 몇 년 · 어떤 법 */
  basis: string
  rows: BasisRow[]
  /** 이 기준을 쓰는 화면 */
  usedIn: string
  note?: string
}

const man = (won: number) => {
  const m = Math.round(won / 10_000)
  if (m >= 10_000) {
    const e = Math.floor(m / 10_000)
    const r = m % 10_000
    return r ? `${e}억 ${r.toLocaleString('ko-KR')}만` : `${e}억`
  }
  return `${m.toLocaleString('ko-KR')}만`
}
const pctOf = (r: number) => `${parseFloat((r * 100).toFixed(3))}%`

/** 누진 구간표 → '1,400만 이하 6%' 줄 */
function bracketRows(table: readonly (readonly [number, number, number])[], unit = '원'): BasisRow[] {
  return table.map(([from, , rate], i) => {
    const to = table[i + 1]?.[0]
    const label = i === 0 ? `${man(to!)} 이하` : to ? `${man(from)} 초과 ~ ${man(to)}` : `${man(from)} 초과`
    return { label: unit === '원' ? label : label, value: pctOf(rate) }
  })
}

/**
 * D-332 기준 연도 · 다음 점검 — 세법은 해마다 1월 · 7월(4대보험 상한)에 바뀐다. 해가 바뀌었는데 숫자를 다시 보지 않았으면 기준표 머리에 알린다.
 * 숫자를 고친 해에 LAW_BASIS_YEAR 를 올린다(그 해의 개정을 반영했다는 뜻).
 */
export const LAW_BASIS_YEAR = 2027
export function lawBasisStatus(today: string): { year: number; nextReview: string; stale: boolean } {
  const nextReview = `${LAW_BASIS_YEAR + 1}-01-01`
  return { year: LAW_BASIS_YEAR, nextReview, stale: today >= nextReview }
}

export function lawBasis(): BasisSection[] {
  // 계산기 함수에서 구간마다 세율을 읽는다 — 식을 여기 다시 적지 않는다
  const slope = (f: (x: number) => number, cuts: readonly number[]) => cuts.map((b, i) => (f(b) - f(i ? cuts[i - 1] : 0)) / (b - (i ? cuts[i - 1] : 0)))
  const fourRates = (f: (x: number) => number) => slope(f, [200_000_000, 20_000_000_000, 300_000_000_000, 400_000_000_000]).map(pctOf).join(' · ')
  const oldRates = slope(oldBracketTax, [12_000_000, 46_000_000, 88_000_000]).map(pctOf).join(' · ')
  const t1 = calculatorOf('t1')
  const t1v = t1 ? defaultValues(t1) : {}
  const loanRate = t1v.g_rate ?? ''
  const giftRels = ['배우자', '직계존속(성년)', '직계존속(미성년)', '직계비속', '기타친족'] as const
  const inheritCuts: [number, string][] = [
    [100_000_000, '1억 이하'],
    [500_000_000, '1억 초과 ~ 5억'],
    [1_000_000_000, '5억 초과 ~ 10억'],
    [3_000_000_000, '10억 초과 ~ 30억'],
    [5_000_000_000, '30억 초과'],
  ]
  const old = defaultTaxUnits('metro', 'sme', 2025)
  const oldLocal = defaultTaxUnits('local', 'sme', 2025)
  const s25 = startupRates('outside', false)
  const s25o = startupRates('overcrowded', false)
  const s26 = startupRates('outside', true)
  const s26m = startupRates('metro', true)
  const s26o = startupRates('overcrowded', true)
  const three = (t: readonly number[]) => t.map((n) => n.toLocaleString('ko-KR')).join(' → ') + '만'
  const REVIEWED = '세무사 검토본 계산기 그대로'
  return [
    {
      id: 'corp',
      title: '법인세 — 계산기마다 쓰는 세율',
      basis: `${REVIEWED} — 과세표준 2억 · 200억 · 3,000억 구간`,
      rows: [
        { label: '05 특정법인 증여의제', value: fourRates(corpTaxLocal) },
        { label: '06 불균등 증자 · 감자 — 법인세 상당액', value: fourRates(corpTaxNational) },
        { label: '01 대표이사 급여 — 회사 절세 효과', value: `${pctOf(S_RATE.corpLow)} · ${pctOf(S_RATE.corpHigh)}(지방소득세 포함)` },
        { label: '07 가지급금 — 법인세 적용세율', value: `기본 ${t1v.g_corp ?? ''}%(화면에서 고칠 수 있음)` },
      ],
      usedIn: '세금 계산기 01 · 05 · 06 · 07 · 절세 설계',
      // 계산기 식은 대표 결정 뒤에만 고친다(D-341) — 낡은 줄은 낡았다고 그대로 말한다
      note: '2026년에 시작한 사업연도부터 법인세율은 10 · 20 · 22 · 25%예요(법인세법 제21217호) — 06 계산기의 법인세 상당액은 그전 세율로 계산돼요(★ 확인).',
    },
    {
      id: 'income',
      title: '소득세 기본세율',
      basis: `${REVIEWED} — 소득세법 §55`,
      rows: [
        ...bracketRows(INC9_BRACKETS),
        { label: '02 퇴직급여(개인 vs 법인 · 퇴직소득세)', value: `1,200만 · 4,600만 · 8,800만 구간표(${oldRates} …)` },
        { label: '지방소득세', value: '소득세의 10% 더' },
        { label: '금융소득 종합과세', value: '이자 · 배당 합계 2,000만 넘는 부분 — 2,000만까지는 14%' },
        { label: '배당가산율(Gross-up)', value: '11%(03 소득세 계산기)' },
      ],
      usedIn: '세금 계산기 01 · 02 · 03 · 절세 설계',
      note: '위 1,400만 · 5,000만 구간표는 03 소득세 · 01 급여 계산기가 쓴다.',
    },
    {
      id: 'retire',
      title: '퇴직소득 — 근속연수공제 · 환산급여공제',
      basis: `${REVIEWED} — 소득세법 §48`,
      rows: [
        ...SERVICE_DED9.map(([from, base, per], i) => {
          const to = SERVICE_DED9[i + 1]?.[0]
          return { label: to ? `근속 ${from === 0 ? 1 : from + 1}~${to}년` : `근속 ${from + 1}년 이상`, value: from === 0 ? `1년마다 ${man(per)}` : `${man(base)} + ${from}년 넘는 1년마다 ${man(per)}` }
        }),
        ...CONV_DED9.map(([from, base, rate], i) => {
          const to = CONV_DED9[i + 1]?.[0]
          return { label: `환산급여 ${i === 0 ? `${man(to!)} 이하` : to ? `${man(from)} 초과 ~ ${man(to)}` : `${man(from)} 초과`}`, value: i === 0 ? '전액 공제' : `${man(base)} + 넘는 금액의 ${pctOf(rate)}` }
        }),
      ],
      usedIn: '세금 계산기 02 › 퇴직소득세 · 03 › 퇴직 · 절세 설계(퇴직금)',
    },
    {
      id: 'insurance',
      title: '4대보험(근로자 몫) · 최저임금 · 근로소득 공제',
      basis: '국민연금법 부칙(법률 제20903호) · 건강보험법 시행령 제44조 · 장기요양보험법 시행령 제4조 · 징수법 시행령 제12조 · 최저임금 고시 제2026-60호 — 2027-01-01 확인',
      rows: [
        // D-1076 급여 계산기는 몇 월분 급여인지로 요율을 고르고(payRatesOn · D-1091 소득세는 간이세액표 금액 그대로) — 세금 계산기 01(대표이사 급여)은 검토본 그대로 2026년 요율이라 따로 적는다
        { label: '국민연금', value: `2027년 ${pctOf(RATES_2027.pensionEach)}(2026년 ${pctOf(RATES_2026.pensionEach)}) · 기준소득 월 ${man(RATES_2027.pensionBaseCap)}원 상한 · ${man(RATES_2027.pensionBaseFloor)}원 하한(2027년 6월까지)` },
        { label: '건강보험', value: `${pctOf(RATES_2027.healthEach)}(2026년과 같음)` },
        { label: '장기요양', value: `2027년 건강보험료의 ${pctOf(RATES_2027.careOfHealth)}(2026년 ${pctOf(RATES_2026.careOfHealth)})` },
        { label: '고용보험(근로자)', value: `2027년 ${pctOf(RATES_2027.employEach)}(2026년 ${pctOf(RATES_2026.employEach)}) · 사업주는 고용안정 ${pctOf(RATES_2027.employStabilityEr)} 더(150인 미만)` },
        { label: '최저임금', value: [...MIN_WAGE_TABLE].reverse().map((w) => `${w.year}년 시간당 ${w.hourly.toLocaleString('ko-KR')}원 · 월 ${w.monthly.toLocaleString('ko-KR')}원`).join(' / ') },
        { label: '01 대표이사 급여 계산기', value: `${REVIEWED} — 국민연금 ${pctOf(S_RATE.natPension)} · 장기요양 ${pctOf(S_RATE.ltc)}(2026년 요율)` },
        { label: '근로소득공제 한도', value: `${man(S_RATE.earnedCap)}원` },
        { label: '표준세액공제', value: `${man(S_RATE.stdCredit)}원` },
      ],
      usedIn: '세금 계산기 01(대표이사 급여) · 절세 설계(월급 바꾸기) · 고용지원금 › 급여 계산기',
    },
    {
      id: 'inherit',
      title: '상속세 · 증여세',
      basis: `${REVIEWED} — 상속세 및 증여세법 §26 · §53`,
      rows: [
        ...inheritCuts.map(([to, label], i) => {
          const prev = inheritCuts[i - 1]?.[0] ?? 0
          const rate = (inheritGiftTax(to) - inheritGiftTax(prev)) / (to - prev)
          return { label: `과세표준 ${label}`, value: pctOf(rate) }
        }),
        ...giftRels.map((r) => ({ label: `증여공제 · ${r}`, value: `${man(giftDeduction(r))}원(10년 합산)` })),
        { label: '상속 일괄공제', value: '5억(기초 2억 + 인적공제가 더 크면 그 금액)' },
        { label: '신고세액공제', value: '08 상속세 계산기 3%' },
        { label: '가업승계 · 가업상속 — 2027.6.30까지', value: '경영 10년부터 · 한도 300억 / 400억(20년) / 600억(30년) · 사후관리 5년' },
        { label: '가업승계 · 가업상속 — 2027.7.1부터', value: '경영 20년부터 · 별표 업종이면서 심사위원회가 기술 · 경영 노하우를 인정한 회사만 · 한도 경영 연수 × 20억(50년 이상 1,000억) · 사후관리 10년(상증법 제22150호 · 조특법 제22152호)' },
        { label: '회사가 자기주식을 살 때 — 2027년부터', value: '보유든 소각이든 배당(의제배당)으로 과세(소득세법 제22151호 §17②)' },
      ],
      usedIn: '세금 계산기 04(증여세) · 08(상속세) · 절세 설계(증여 · 상속)',
    },
    {
      id: 'loan',
      title: '가지급금 · 비상장주식',
      basis: `${REVIEWED} — 법인세법 시행규칙(당좌대출이자율) · 상증법 시행령 §54~§56`,
      rows: [
        { label: '가지급금 인정이자율', value: `${loanRate}% (당좌대출이자율)` },
        { label: '순손익 가중치', value: '결산연도 3 · 직전연도 2 · 1년전 1' },
        { label: '순손익가치 환원율', value: '10%' },
        { label: '일반법인 비중', value: '순손익 3 : 순자산 2' },
        { label: '부동산 50% 이상', value: '순손익 2 : 순자산 3 (80% 이상이면 순자산만)' },
        { label: '하한', value: '1주 순자산가치의 80%' },
      ],
      usedIn: '세금 계산기 07(가지급금) · 09(비상장주식) · 크레탑 주식가치 · 절세 설계',
    },
    {
      id: 'employ',
      title: '통합고용세액공제(중소기업 · 1명당)',
      basis: '조특법 §29의8 — 인원이 늘어난 해로 표를 고른다(2026-01-01 이후 시작하는 과세연도부터 개편)',
      rows: [
        { label: '2026~ 청년 등 · 수도권', value: three(SME_2026.metro.youth) },
        { label: '2026~ 청년 등 · 지방', value: three(SME_2026.local.youth) },
        { label: '2026~ 일반 · 수도권', value: three(SME_2026.metro.normal) },
        { label: '2026~ 일반 · 지방', value: three(SME_2026.local.normal) },
        { label: '2025년까지 늘어난 인원', value: `3년 같은 금액 — 청년 등 ${old.youth.toLocaleString('ko-KR')} · ${oldLocal.youth.toLocaleString('ko-KR')}만 / 일반 ${old.normal} · ${oldLocal.normal}만(수도권 · 지방)` },
      ],
      usedIn: '고용지원금 › 명부 진단 · 한 장 설계서(청년 · 만 60세 이상 채용) · 맞춤 추천 고용 카드',
      note: '청년 등 = 청년 · 장애인 · 만 60세 이상 · 경력단절. 2·3년 차는 인원을 유지할 때. 중견기업 개편 단가는 화면에서 직접 넣는다.',
    },
    {
      // D-334 고용지원금 금액도 규칙표(programs.ts)에서 읽는다
      id: 'subsidy',
      title: '고용지원금(사업주 몫 · 1명당)',
      basis: '고용노동부고시 제2026-126호(2027.1.1) · 2027년도 공고 제2026-680호 · 청년도약은 2026년 지침(2027년 지침은 아직) · 계속고용은 고시 제2026-36호',
      rows: [
        { label: '청년일자리도약장려금', value: `${man(DEFAULT_PROGRAMS.youth_jump.totalAmount)}(6 · 9 · 12개월) — 수도권은 취업애로 청년만 · 청년 본인 몫(따로 · 2년): 2026년 채용은 비수도권 480만 ~ 720만 · 2027년 채용은 1/25부터 수도권 480만 · 비수도권 1,440만 ~ 1,800만(고용노동부 발표 — 새 지침으로 확인)` },
        { label: '고령자 계속고용장려금', value: `수도권 월 30만 · 비수도권 월 40만, 최대 3년(${man(DEFAULT_PROGRAMS.senior_continue.totalAmount)} · ${man(programForRegion(DEFAULT_PROGRAMS.senior_continue, '비수도권').totalAmount)}) — 정년에 이른 기존 직원` },
        // D-339 요건 — 취업규칙을 올리면 회사 정보 '정년 · 계속고용' 칸으로 읽는다
        { label: '계속고용장려금 요건', value: '정년을 1년 넘게 운영한 회사가 정년 연장 · 폐지 · 정년 뒤 재고용을 취업규칙 등에 두고 시행 · 시행일부터 5년 안에 종전 정년에 이르는 직원(정년 전 2년 넘게 근무) · 60세 이상 피보험자 30% 이하 · 분기마다 피보험자 30%(최대 30명 · 10명 미만은 3명)까지' },
        { label: '시니어 인턴십(만 60세 이상 채용)', value: `최대 ${man(DEFAULT_PROGRAMS.senior_intern.totalAmount)}` },
        { label: '정규직 전환 지원', value: `최대 ${man(DEFAULT_PROGRAMS.regular_convert.totalAmount)}(피보험자 5인 이상 30인 미만 · 2027년 참여신청부터 30인 이상은 비정규직 청년을 바꿀 때 · 사전 승인)` },
      ],
      usedIn: '고용지원금 › 채용 진단 · 명부 진단 · 상황 예시 · 한 장 설계서 · 맞춤 추천 고용 카드',
      note: '회사 주소로 수도권(서울 · 경기 · 인천) · 비수도권을 정한다. 지원금 관리에서 금액을 직접 고친 표는 그 금액을 쓴다.',
    },
    {
      // 신청기한 · 감원 제한 — 지원금마다 기준일 · 기한 · 제한이 다르다(값과 출처는 고용지원금 규칙표 claimRules.ts 한 곳)
      id: 'subsidyClaim',
      title: '고용지원금 신청기한 · 감원 제한',
      basis: `고용보험법 시행령 · 시행규칙, 고용노동부 고시 · 사업운영 지침 — ${CLAIM_RULES_CHECKED_ON} 확인(청년도약 2027년 채용분은 새 지침 전이라 넣지 않음)`,
      rows: Object.values(CLAIM_RULES).map((r) => ({
        label: DEFAULT_PROGRAMS[r.programId]?.name ?? r.programId,
        value: `${[r.basis, ...r.claim.map((c) => c.text)].join(' · ')} · 감원 제한: ${r.layoff.kind === 'restricted' ? r.layoff.window : r.layoff.kind === 'none' ? '없음' : '확인 못 함'} · 기준일: ${r.baseLabel} — ${[r.source, ...r.claim.map((c) => c.source)].filter((x, i, a): x is NonNullable<typeof x> => !!x && a.findIndex((y) => y?.doc === x.doc) === i).map((x) => `${x.doc}${x.effective ? `(${x.effective})` : ''}`).join(' · ')}`,
      })),
      usedIn: '고용지원금 › 회차 일정 · 오늘 할 일 알림 · 채용 진단 · 명부 진단의 미청구 지원금 발굴',
      note: "신청 가능일이 지난 것은 '신청 지연', 신청기한까지 지난 것은 '기한 만료' 로 가른다. 기한을 확인하지 못한 지원금 · 회차는 만료라고 하지 않는다. 이미 등록한 직원의 회차 · 받은 금액은 새 기준으로 바꾸지 않는다.",
    },
    {
      id: 'startup',
      title: '창업중소기업 세액감면(법인세 · 소득세 5년)',
      basis: '조특법 §6 · 시행령 §5 — 창업일로 표를 고른다',
      rows: [
        { label: '2025년까지 창업 · 과밀억제권역 밖', value: s25.text },
        { label: '2025년까지 창업 · 과밀억제권역', value: s25o.text },
        { label: '2026~ 수도권 밖 · 인구감소지역', value: s26.text },
        { label: '2026~ 수도권(과밀 · 인구감소지역 밖)', value: s26m.text },
        { label: '2026~ 과밀억제권역', value: s26o.text },
        // D-1077 2027년부터 창업 — 네 권역(시행령 전이라 고시로)
        { label: '2027~ 1 · 2 · 3 · 4권역(일반)', value: (['1', '2', '3', '4'] as const).map((z) => `${ZONE27_RATES[z].general}%`).join(' · ') },
        { label: '2027~ 1 · 2 · 3 · 4권역(청년)', value: (['1', '2', '3', '4'] as const).map((z) => `${ZONE27_RATES[z].youth}%`).join(' · ') },
        { label: '2027~ 과밀억제권역', value: '청년 50% · 일반 0%(그대로)' },
        { label: '창업 3년 안 벤처 확인(창업벤처)', value: `2026년까지 확인 ${VENTURE_STARTUP_RATE}%(권역 무관) · 2027년부터 확인은 1 ~ 4권역 ${(['1', '2', '3', '4'] as const).map((z) => `${ZONE27_RATES[z].venture}%`).join(' · ')} — 확인받은 뒤 처음 소득이 난 해부터 5년 · 지금 법은 2027.12.31 확인까지(2026년까지 §6② · 2027년부터 §6①1호라목)` },
        { label: '장부 없이 추계로 신고하면', value: '2027년에 시작하는 과세연도부터 창업감면을 받지 못함(조특법 §128①2호 · 부칙 §33①)' },
        { label: '취득세 · 재산세(지방세)', value: '2026년까지 창업 — 과밀억제권역 밖 · 2027년부터 창업 — 수도권 밖(수도권 인구감소지역 포함)만(지특법 §58의3)' },
        // D-336
        { label: '같은 해 통합고용세액공제와', value: '2025년 이후 창업은 함께 못 받을 수 있음(큰 쪽 선택 · 범위 ★ 세무사) · 2024년까지 창업은 함께 받는 쪽' },
      ],
      usedIn: '창업감면 판정 · 상황 예시 · 한 장 설계서(창업 5년 안 채용) · 맞춤 추천',
      note: `수도권 인구감소지역 = 경기 가평 · 연천, 인천 강화 · 옹진(회사 주소로 저절로). 1 ~ 4권역은 시행령이 나오기 전이라 ${ZONE27_SOURCE}로 봐요(★ 확인).`,
    },
    {
      id: 'rnd',
      title: '연구개발비 세액공제(중소기업 당기분)',
      basis: '조특법 §10',
      rows: Object.entries(CATEGORY_RATES)
        .filter(([k]) => k !== '미정')
        .map(([k, v]) => ({ label: k, value: `${v}%${k === '일반 R&D' ? '' : ' 부터(분야 · 비중에 따라 더)'}` }))
        .concat([{ label: '지방에서 쓴 연구개발비 — 2027년에 시작하는 과세연도부터', value: '위 비율 × 비용이 발생한 곳의 비율 — 1권역 100 · 2권역 110 · 3권역 130 · 4권역 150%(합계 50% 한도 · 조특법 제22152호)' }]),
      usedIn: '연구소 › 세액공제 예상 · 한 장 설계서(연구소 만들기) · 상황 예시',
      note: '지방 비율은 시행령이 나오기 전이라 예상 금액에는 넣지 않고 한 줄로만 말해요(★ 확인).',
    },
  ]
}
