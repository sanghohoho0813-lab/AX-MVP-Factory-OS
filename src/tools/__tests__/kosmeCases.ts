/** 중진공 2027년 공고(제2026-686호) — 공고 문장 하나에 경우 하나. tools.test.ts 가 부른다 */
import { DEFAULT_INPUT, runDiagnosis } from '../policyFunding/diagnosis'
import { buildProfile } from '../policyFunding/engine/knowledgeEngine'
import { judgeKosme, kosmeExcluded, kosmeInYear, kosmeOfficesOf, kosmeOpensText, kosmeRoundOf, kosmeRoundShort } from '../policyFunding/kosme/judge'
import { DEBT_RATIO_NO_EQUITY, KOSME_FUNDS } from '../policyFunding/kosme/notice2027'
import type { DiagnosisInput } from '../policyFunding/types'
import { kosmeHistory } from '../policyFunding/kosme/history'
import { kosmeNowText } from '../policyFunding/kosme/judge'
import type { FundingApplication } from '../../types/clientOps'

type Check = (name: string, ok: boolean, detail?: string) => void

export function kosmeCases(check: Check): void {
  const OK: Partial<DiagnosisInput> = { businessType: '법인사업자', industry: '자동차부품 제조', employees: '10명 이상', taxArrears: '없음', insuranceArrears: '없음', ceoAge: '50세 이상' }
  const j = (p: Partial<DiagnosisInput>) => judgeKosme(buildProfile({ ...DEFAULT_INPUT, ...OK, ...p }))
  const keys = (x: ReturnType<typeof j>) => x.fits.map((f) => `${f.fund.key}:${f.state}`).join()
  const show = (x: ReturnType<typeof j>) => JSON.stringify({ s: x.state, l: x.line, k: keys(x), c: x.checks, st: x.stops.map((v) => v.rule + v.text) })

  const made = j({ years: '3~7년' })
  check('중진공 2027: 업력 7년 미만 제조 법인 → 창업기업지원융자(일반)', made.state === 'open' && keys(made).startsWith('startup:fit') && made.line === '중진공 창업기업지원융자(일반) 조건에 맞아요', show(made))
  const youth = j({ years: '1~3년', ceoAge: '만 39세 이하' })
  check('중진공 2027: 만 39세 이하 · 7년 미만 → 청년전용창업자금이 먼저', keys(youth).startsWith('youth:fit,startup:fit'), show(youth))
  const noAge = j({ years: '1~3년', ceoAge: '미확인' })
  check('중진공 2027: 대표 나이를 모르면 청년 자금을 확인할 것으로', noAge.state === 'open' && noAge.checks.some((c) => c.includes('청년전용창업자금')), show(noAge))

  // 업력 7년 이상 — 운전자금만은 안 나온다(16 ~ 17쪽)
  const old = j({ years: '7년 이상', purpose: '운전자금' })
  check('중진공 2027: 업력 7년 이상 · 운전자금만 · 기술 없음 → 확인(시설 투자 · 기술부터)', old.state === 'check' && !keys(old).includes('startup') && old.checks.some((c) => c.includes('운전자금만은 안 나와요')), show(old))
  const oldTech = j({ years: '7년 이상', bonusItems: ['특허 보유'] })
  check('중진공 2027: 7년이 넘어도 특허가 있으면 기술혁신개발융자', oldTech.state === 'open' && keys(oldTech).startsWith('tech:fit'), show(oldTech))
  const oldFac = j({ years: '7년 이상', purpose: '시설자금' })
  check('중진공 2027: 7년 이상 · 시설 투자 → 혁신성장지원(일반) · 금리 −0.3%p', oldFac.state === 'open' && keys(oldFac).startsWith('growth:fit') && oldFac.boosts.some((b) => b.includes('−0.3%p')), show(oldFac))
  const it7 = j({ years: '7년 이상', industry: '소프트웨어 개발', purpose: '운전자금' })
  check('중진공 2027: 7년 이상 IT — 지식서비스산업이면 운전자금도(단정하지 않음)', it7.fits.some((f) => f.fund.key === 'growth' && f.state === 'maybe' && f.why.includes('지식서비스')), show(it7))

  // ⑨ 소상공인
  const cafe = j({ industry: '카페', employees: '1~4명', businessType: '개인사업자', years: '1~3년' })
  check('중진공 2027: 직원 1~4명 카페 → 대상 아님(⑨ 소상공인) · 예외를 같이', cafe.state === 'closed' && cafe.stops[0].rule === '⑨' && !!cafe.stops[0].except && cafe.line.includes('소상공인'), show(cafe))
  const smallMake = j({ employees: '1~4명', years: '1~3년' })
  check('중진공 2027: 소상공인이라도 제조업은 신청할 수 있다', smallMake.state === 'open', show(smallMake))
  const smallIt = j({ industry: '앱개발', employees: '1~4명', years: '1~3년' })
  check('중진공 2027: 소상공인 IT — 혁신성장 분야인지 확인(막지도 · 맞다고도 하지 않음)', smallIt.state === 'check' && smallIt.fits.every((f) => f.state === 'maybe') && smallIt.line.includes('혁신성장'), show(smallIt))
  const smallExp = j({ industry: '생활용품 도소매', employees: '1~4명', bonusItems: ['수출 실적'] })
  check('중진공 2027: 수출 실적이 있는 소상공인 → 수출기업융자만', smallExp.state === 'open' && keys(smallExp) === 'export:fit', show(smallExp))
  const smallSoc = j({ industry: '청소', employees: '1~4명', bonusItems: ['사회적기업'] })
  check('중진공 2027: 사회적기업은 소상공인이어도', smallSoc.state === 'open' && smallSoc.limit.includes('100억'), show(smallSoc))
  const unk = j({ industry: '생활용품 도소매', employees: '1~4명', employeesAssumed: '1~4명' })
  check('중진공 2027: 직원 수를 모르고 기본값으로 센 것이면 막지 않고 확인', unk.state !== 'closed' && unk.checks.some((c) => c.startsWith('직원 수 확인')), show(unk))
  const picked = j({ industry: '생활용품 도소매', employees: '5~9명', employeesAssumed: '1~4명' })
  check('중진공 2027: 그 칸을 사람이 바꾸면 더는 모르는 것이 아니다', !picked.checks.some((c) => c.startsWith('직원 수 확인')) && picked.state === 'open', show(picked))
  const truck = j({ industry: '화물운송', employees: '5~9명', years: '1~3년' })
  check('중진공 2027: 운수업은 10명 미만이 소상공인 — 글에도 10명', truck.state === 'closed' && truck.line.includes('10명 미만'), show(truck))

  // ⑤ 융자제외 업종
  const EX: [string, string | null, boolean?][] = [
    ['인테리어', '건설업', true],
    ['종합건설업', '건설업', true],
    ['전기공사업', null],
    ['소방시설공사', null],
    ['냉난방 설비공사', null],
    ['제조업, 인테리어', '건설업', false],
    ['간판 제작 시공', '건설업', false],
    ['치과의원', '보건업', true],
    ['의료기기 도매', null],
    ['병원 컨설팅', '보건업', false],
    ['부동산 임대', '부동산업', true],
    ['부동산 플랫폼 개발', '부동산업', false],
    ['세무사', '법무 · 회계 · 세무', true],
    ['입시학원', '입시 · 일반 교과 학원', true],
    ['외국어학원', null],
    ['보험대리점', '금융 · 보험업', true],
    ['호프집', '주점업', true],
    ['치킨집', null],
    ['안마의자 제조', '무도장 · 점술 · 안마', false],
    ['스포츠마사지', null],
    ['옥외 시설물 축조 시공', null],
    ['태양광 시공', '건설업', false],
    ['자동차부품 제조', null],
    ['소프트웨어 개발', null],
    ['', null],
  ]
  for (const [text, label, sure] of EX) {
    const r = kosmeExcluded(text)
    check(`중진공 2027: 제외 업종 '${text}' → ${label ?? '아님'}${label ? (sure ? '(분명)' : '(주된 업종 확인)') : ''}`, (r?.rule.label ?? null) === label && (!label || r?.sure === sure), JSON.stringify({ l: r?.rule.label, s: r?.sure }))
  }
  const hosp = j({ industry: '치과의원', years: '1~3년' })
  check('중진공 2027: 치과 → 보건업은 빠지는 업종 · 예외(사회적경제기업)', hosp.state === 'closed' && hosp.line === '보건업은 중진공 정책자금에서 빠지는 업종이에요' && hosp.stops[0].except === '사회적경제기업은 신청할 수 있어요', show(hosp))

  // ③ ④ ⑩
  check('중진공 2027: 체납 중이면 신청할 수 없다(③)', j({ taxArrears: '있음' }).stops.some((s) => s.rule === '③'))
  check('중진공 2027: 회생 정보가 남아 있으면(④) 구조개선융자 길', j({ debtRelief: '회생' }).stops.some((s) => s.rule === '④' && !!s.except?.includes('구조개선')))
  const hi = j({ years: '7년 이상', debtRatioPct: 430, bonusItems: ['특허 보유'] })
  check('중진공 2027: 자동차 부품 제조 부채비율 430% > 424.2%(⑩)', hi.state === 'closed' && hi.stops[0].text.includes('424.2%'), show(hi))
  check('중진공 2027: 420% 는 안 넘는다', j({ years: '7년 이상', debtRatioPct: 420, bonusItems: ['특허 보유'] }).state === 'open')
  check('중진공 2027: 업력 7년 미만은 부채비율을 보지 않는다', j({ years: '3~7년', debtRatioPct: 900 }).state === 'open')
  const ind = j({ years: '7년 이상', debtRatioPct: 900, businessType: '개인사업자', bonusItems: ['특허 보유'] })
  check('중진공 2027: 개인사업자는 간편장부 대상인지부터(막지 않음)', ind.state === 'open' && ind.checks.some((c) => c.includes('간편장부')), show(ind))
  check('중진공 2027: 법인 자본잠식 · 7년 이상 → 제한', j({ years: '7년 이상', debtRatioPct: DEBT_RATIO_NO_EQUITY }).stops.some((s) => s.text.includes('자본잠식')))
  const plain = j({ years: '7년 이상', industry: '금속가공 플라스틱 사출 제조', debtRatioPct: 340, bonusItems: ['특허 보유'] })
  // 45쪽 '하위코드 항목이 있을 경우 우선 적용' — 걸린 기준을 모두 넘을 때만 막고, 하나라도 넘으면 확인
  check('중진공 2027: 세부 업종이 둘이면 — 사이면 확인(플라스틱 321.6 < 340 < 금속가공 349.2) · 단정하지 않음', plain.state === 'check' && plain.stops.length === 0 && plain.line.includes('321.6%'), show(plain))
  const debt = (industry: string, debtRatioPct: number, more: Partial<DiagnosisInput> = {}) => j({ years: '7년 이상', bonusItems: ['특허 보유'], industry, debtRatioPct, ...more })
  const D: [string, number, 'open' | 'check' | 'closed'][] = [
    ['자동차 부품 절삭가공 제조', 340, 'open'],
    ['반도체 장비 제조', 320, 'closed'],
    ['식품 기계 제조', 320, 'check'],
    ['간판 제조', 335, 'open'],
    ['간판 제조', 345, 'closed'],
    ['산업용 기계 수리업', 400, 'open'],
    ['건설기계 임대', 400, 'open'],
    ['조립금속 제조', 340, 'open'],
    ['조립금속 제조', 510, 'closed'],
  ]
  for (const [ind0, n, want] of D) check(`중진공 2027 ⑩: ${ind0} ${n}% → ${want}`, debt(ind0, n).state === want, show(debt(ind0, n)))
  check('중진공 2027 ⑩: 세부 업종을 모르는 제조업은 기준이 갈린다고 알린다', debt('조립금속 제조', 340).checks.some((c) => c.includes('212 ~ 500%')))
  // 27쪽 — 긴급경영안정은 부채비율을 보지 않는다
  const dn = debt('플라스틱 사출 제조', 400, { thisYearTrend: '감소' })
  check('중진공 2027 ⑩: 부채비율을 넘었어도 매출이 줄었으면 긴급경영안정융자만(막았다고 하지 않음)', dn.state === 'check' && keys(dn) === 'emergency:maybe' && dn.line.includes('긴급경영안정'), show(dn))
  check('중진공 2027 ⑩: 막힌 곳에도 기준을 안 보는 자금을 예외로', !!debt('플라스틱 사출 제조', 400).stops[0]?.except?.includes('긴급경영안정'))

  // ⑪ 한계기업은 업력 5년 초과부터(9쪽) — '3 ~ 7년' 구간에도 섞여 있다
  const loss5 = j({ years: '3~7년', netProfit: '적자', debtRatioPct: DEBT_RATIO_NO_EQUITY })
  check('중진공 2027 ⑪: 업력 3 ~ 7년 · 적자 · 자본잠식 → 맞는다고 하지 않고 확인', loss5.state === 'check' && loss5.line.includes('5년'), show(loss5))
  const thin = j({ years: '7년 이상', interestCoverage: '낮음', purpose: '시설자금' })
  check('중진공 2027 ⑪: 이자를 못 버는 회사 → 3년 연속인지 확인', thin.state === 'open' && thin.checks.some((c) => c.includes('3년 연속')), show(thin))
  // D-1104 두 해 · 세 해 결산을 아는 만큼만 — 해당하면 막힘, 아니면 묻지 않는다
  const LIMIT = { years: '7년 이상', netProfit: '적자', debtRatioPct: DEBT_RATIO_NO_EQUITY, over5Years: true } as const
  const both = j({ ...LIMIT, lossTwoYears: true })
  check('중진공 2027 ⑪: 2년 연속 적자 + 전액 잠식을 알면 제한(성과창출기업은 별도 평가라고 밝힘)', both.stops.some((s) => s.rule === '⑪' && (s.except ?? '').includes('성과창출기업')), show(both))
  const onlyOne = j({ ...LIMIT, debtRatioPct: 300, lossTwoYears: false, lowCoverage3y: false })
  check('중진공 2027 ⑪: 지난해가 흑자고 이자도 벌었으면 한계기업을 묻지 않는다', !onlyOne.stops.some((s) => s.rule === '⑪') && !onlyOne.checks.some((c) => /2년 연속|3년 연속/.test(c)), show(onlyOne))
  const cover = j({ years: '7년 이상', netProfit: '흑자', debtRatioPct: 200, over5Years: true, lowCoverage3y: true })
  check('중진공 2027 ⑪: 3년 연속 이자를 못 벌었으면 흑자여도 제한', cover.stops.some((s) => s.rule === '⑪' && s.text.includes('3년 연속')), show(cover))
  const half = j({ years: '3~7년', netProfit: '적자', debtRatioPct: 200, lossTwoYears: true })
  check('중진공 2027 ⑪: 자본이 남아 있으면 전액 잠식은 묻지 않고 3년 이자만 묻는다', half.checks.some((c) => c.includes('3년 연속')) && !half.checks.some((c) => c.includes('2년 연속')), show(half))
  check('중진공 2027 ⑪: 업력 5년이 안 된 것을 알면 묻지 않는다', !j({ years: '3~7년', netProfit: '적자', over5Years: false }).checks.some((c) => /2년 연속|3년 연속/.test(c)))
  const maybe5 = j({ ...LIMIT, years: '3~7년', over5Years: undefined, lossTwoYears: true })
  check('중진공 2027 ⑪: 업력을 정확히 모르면 막힘이 아니라 확인', !maybe5.stops.some((s) => s.rule === '⑪') && maybe5.state === 'check', show(maybe5))
  check('중진공 2027 ⑪: 3년이 안 된 회사에는 말하지 않는다', !j({ years: '1~3년', netProfit: '적자' }).checks.some((c) => c.includes('2년 연속')))

  // ④ 신용회복 · 연체
  check('중진공 2027 ④: 신용회복 · 연체는 정보가 남아 있는지 확인부터(맞는다고 하지 않음)', j({ debtRelief: '신용회복' }).state === 'check' && j({ recentDelinquency: '있음' }).line.includes('신용정보원'), show(j({ debtRelief: '신용회복' })))

  // ⑨ '만드는 회사' 예외 — 빌려주고 · 설계하고 · 파는 곳은 아니다(8쪽)
  for (const ind1 of ['건설기계 임대', '사무용 기계 렌탈', '기계 설계']) check(`중진공 2027 ⑨: 직원 1~4명 '${ind1}' → 제조업 예외가 아니다`, j({ industry: ind1, employees: '1~4명', years: '1~3년' }).state !== 'open', show(j({ industry: ind1, employees: '1~4명', years: '1~3년' })))
  const mix = j({ industry: '식품 가공 유통', employees: '1~4명', years: '1~3년' })
  check("중진공 2027 ⑨: '식품 가공 유통' → 업태가 제조업인지 확인", mix.state === 'check' && mix.line.includes('업태'), show(mix))
  check('중진공 2027 ⑨: 만드는 회사라고 고른 곳은 그대로', j({ industry: '식품 가공 유통', actualBusiness: '제조', employees: '1~4명', years: '1~3년' }).state === 'open')
  const yc = j({ industry: '관광 서비스', employees: '1~4명', years: '1~3년', ceoAge: '만 39세 이하' })
  check('중진공 2027 ⑨: 청년 소상공인 — 중점지원분야면 청년전용창업자금이 된다고 같이', yc.state === 'closed' && !!yc.stops[0].except?.includes('청년전용창업자금'), show(yc))

  // 그 밖
  const soc7 = j({ years: '7년 이상', purpose: '운전자금', bonusItems: ['사회적기업'] })
  check('중진공 2027: 사회적경제기업은 7년이 넘어도 운전자금이 된다(17쪽)', soc7.state === 'open' && keys(soc7).startsWith('growth:fit') && !soc7.checks.some((c) => c.includes('운전자금만은')), show(soc7))
  check('중진공 2027: 법인전환이면 업력을 개인사업 때부터 — 7년 미만 법인에만', made.checks.some((c) => c.includes('개인사업을 시작한 날')) && !j({ years: '1~3년', businessType: '개인사업자' }).checks.some((c) => c.includes('개인사업을 시작한 날')))
  check('중진공 2027: 신산업 창업분야는 10년까지(7년 이상 IT 에 알림)', it7.checks.some((c) => c.includes('10년까지')), show(it7))
  check('중진공 2027: 우대금리는 고정금리인 청년전용창업자금을 뺀다(43쪽)', j({ years: '1~3년', ceoAge: '만 39세 이하', bonusItems: ['여성기업'] }).boosts[0].includes('빼고'))
  check('중진공 2027: 이차보전은 7년 미만도(기술 · 수출)', keys(j({ years: '3~7년', bonusItems: ['특허 보유'] })).includes('subsidy:maybe'))

  check('중진공 2027: 여성기업 → 금리 −0.1%p · 운전 10억 · 총한도 100억', (() => { const w = j({ years: '1~3년', bonusItems: ['여성기업'] }); return w.boosts.some((b) => b.includes('−0.1%p') && b.includes('10억')) && w.limit.includes('100억') })())

  // 추천 기관 순서에도 — 공고에서 막힌 업체에 중진공을 권하지 않는다
  const r = runDiagnosis({ ...DEFAULT_INPUT, ...OK, industry: '치과의원', years: '1~3년', revenue: '10~30억', purpose: '시설자금' })
  check('중진공 2027: 막힌 업체는 추천 기관에서 빠지고 까닭이 후순위에', !r.agencies.some((a) => a.name === '중소벤처기업진흥공단') && (r.deprioritized ?? []).some((d) => d.name === '중소벤처기업진흥공단' && d.reason.includes('보건업') && d.reason.includes('⑤')), JSON.stringify(r.deprioritized))
  check('중진공 2027: 진단 결과에 같은 판정이 실린다', r.kosme?.state === 'closed' && r.kosme.line === hosp.line)
  check('중진공 2027: 막힌 업체의 세부 후보에 창업기업지원융자가 없다', !(r.specialTracks ?? []).some((t) => t.name.startsWith('창업기업지원융자')))

  // 관할 · 접수일 · 해
  const OF: [string, string][] = [
    ['서울 강남구 테헤란로 1', '서울남부지부'],
    ['경기도 성남시 분당구 판교로 1', '경기동부지부'],
    ['경기 화성시 봉담읍 1', '경기남부지부'],
    ['경기 화성시 남양읍 1', '경기서부지부'],
    ['경기도 부천시 1', '인천지역본부 · 경기북부지부'],
    ['인천 서구 청라대로 1', '인천서부지부'],
    ['부산광역시 해운대구 1', '부산동부지부'],
    ['대구 달서구 1', '대구지역본부'],
    ['경남 고성군 1', '경남서부지부'],
    ['강원특별자치도 고성군 1', '강원영동지부'],
    ['제주특별자치도 제주시 1', '제주지역본부'],
    ['세종특별자치시 한누리대로 1', '세종지역본부'],
    ['광주광역시 광산구 1', '광주지역본부'],
    ['경기도 광주시 1', '경기동부지부'],
    ['서울', ''],
    ['', ''],
  ]
  for (const [a, want] of OF) check(`중진공 2027: 관할 '${a}' → ${want || '모름'}`, kosmeOfficesOf(a).join(' · ') === want, kosmeOfficesOf(a).join(' · '))
  // 첫 신청은 회사가 있는 곳마다 다르다 — 서울 · 지방 1/4 ~ 5 · 경기 · 인천 1/6 ~ 7(보도자료 원문)
  const SE = '서울 강남구 테헤란로 1', GG = '경기 화성시 동탄대로 1'
  check('중진공 2027: 첫 신청 날 — 서울 · 부산 1/4 ~ 1/5 · 화성 · 인천 1/6 ~ 1/7 · 주소를 모르거나 경기 광주인지 모르면 둘 다',
    kosmeRoundOf(SE)?.from === '2027-01-04' && kosmeRoundOf('부산광역시 사상구 1')?.to === '2027-01-05' && kosmeRoundOf(GG)?.from === '2027-01-06' && kosmeRoundOf('인천 남동구 1')?.to === '2027-01-07' && kosmeRoundOf('') === null
      && kosmeOpensText('2027-01-02', SE) === '올해 첫 신청은 1/4 ~ 1/5' && kosmeOpensText('2027-01-05', SE) === '올해 첫 신청은 1/5까지' && kosmeOpensText('2027-01-05', GG) === '올해 첫 신청은 1/6 ~ 1/7' && kosmeOpensText('2027-01-06', SE) === ''
      && kosmeOpensText('2027-01-02') === '올해 첫 신청은 서울 · 지방 1/4 ~ 1/5 · 경기 · 인천 1/6 ~ 1/7' && kosmeOpensText('2027-01-06') === '올해 첫 신청은 경기 · 인천 1/7까지' && kosmeRoundShort(GG, '2027-01-07') === '1/7까지' && kosmeRoundShort(GG, '2027-01-08') === '',
    JSON.stringify([kosmeOpensText('2027-01-02'), kosmeOpensText('2027-01-06'), kosmeRoundOf('경기도 광주시 1')]))
  check('중진공 2027: 첫 신청이 끝나면 접수일 글 없음 · 다음 해에는 이 표로 말하지 않음', kosmeOpensText('2027-01-08') === '' && kosmeInYear('2027-12-31') && !kosmeInYear('2028-01-01'))
  check('중진공 2027: 자금마다 공고 쪽수 · 한도 · 금리 · 기간이 있다', Object.values(KOSME_FUNDS).every((f) => f.page > 0 && f.limit && f.rate && f.term && f.who))

  // 지난 신청 기록 — ⑫ 해가 다르면 다시 낼 수 있다
  const app = (p: Partial<FundingApplication>): FundingApplication => ({ id: 'a1', programName: '중진공 창업기업자금', institution: '중소벤처기업진흥공단', status: 'rejected', applyDueDate: '', submittedAt: '2026-09-01', resultAt: '2026-10-20', requestedAmount: null, approvedAmount: null, note: '', updatedAt: '2026-10-20T00:00:00.000Z', ...p }) as FundingApplication
  const h = (apps: FundingApplication[], today: string) => kosmeHistory({ fundingApplications: apps }, today)
  check('중진공 2027: 지난해 10/20 떨어짐 → 올해 다시 낼 수 있다(⑫ 예외)', h([app({})], '2027-01-04').again === '지난해 10/20 중진공 떨어진 건 — 해가 바뀌어 다시 낼 수 있어요' && h([app({})], '2027-01-04').check === '', JSON.stringify(h([app({})], '2027-01-04')))
  check('중진공 2027: 같은 해에 떨어졌으면 6개월 뒤부터', h([app({ submittedAt: '2027-02-01', resultAt: '2027-02-28' })], '2027-03-10').check === '올해 2/28 중진공 탈락 — 8/29부터 다시 낼 수 있어요(긴급경영안정 · 사업전환 · 구조개선은 바로)' && h([app({ submittedAt: '2027-02-01', resultAt: '2027-02-28' })], '2027-09-01').check === '', JSON.stringify(h([app({ submittedAt: '2027-02-01', resultAt: '2027-02-28' })], '2027-03-10')))
  check('중진공 2027: 하반기에 떨어졌으면 내년부터', h([app({ submittedAt: '2027-08-01', resultAt: '2027-09-10' })], '2027-10-01').check.includes('내년부터'))
  check('중진공 2027: 결과 날만 알면 그 해로 · 날을 모르면 말하지 않음', !!h([app({ submittedAt: null })], '2027-01-04').again && !h([app({ submittedAt: null, resultAt: null })], '2027-01-04').again)
  check('중진공 2027: 그 뒤 새로 낸 건이 있으면 지난 탈락은 말하지 않음', h([app({}), app({ id: 'a2', status: 'reviewing', submittedAt: '2026-12-01', resultAt: null })], '2027-01-04').again === '')
  check('중진공 2027: 다른 기관(신용보증기금) 탈락은 보지 않음', h([app({ programName: '신용보증기금 보증', institution: '신용보증기금' })], '2027-01-04').again === '')
  check('중진공 2027: 지원사업 공고에서 만든 신청 건은 보지 않음', h([app({ noticeId: 'n1' })], '2027-01-04').again === '')
  const got = (id: string, on: string) => app({ id, status: 'selected', executedAmount: 1e8, executedAt: on, resultAt: on, submittedAt: on })
  check('중진공 2027: 5년 안에 세 번 받았으면 확인(⑮) · 두 번이면 아님', h([got('1', '2023-03-01'), got('2', '2024-03-01'), got('3', '2025-09-01')], '2027-01-04').check.includes('3번') && h([got('1', '2021-03-01'), got('2', '2024-03-01'), got('3', '2025-09-01')], '2027-01-04').check === '')

  check('중진공 2027 ⑮: 긴급경영안정 · 이차보전으로 받은 것은 세지 않는다(11쪽)', h([{ ...got('1', '2023-03-01'), programName: '중진공 긴급경영안정융자' }, { ...got('2', '2024-03-01'), programName: '중진공 이차보전' }, got('3', '2025-09-01')], '2027-01-04').check === '')
  check('중진공 2027: 왜 지금 — 첫날 전 · 첫 신청 때 · 지난 뒤 · 지난해 떨어진 곳', kosmeNowText(made, '', '2027-01-02', SE) === '중진공 창업기업지원융자 신청 1/4 ~ 1/5' && kosmeNowText(made, '', '2027-01-05', GG) === '중진공 창업기업지원융자 신청 1/6 ~ 1/7' && kosmeNowText(made, '', '2027-01-05', SE) === '중진공 창업기업지원융자 신청 1/5까지' && kosmeNowText(made, '', '2027-01-06', SE) === '중진공 창업기업지원융자 — 다음 신청은 2월 초예요' && kosmeNowText(old, 'x', '2027-01-02', GG) === '지난해 떨어진 중진공 자금, 올해 다시 낼 수 있어요 — 신청 1/6 ~ 1/7' && kosmeNowText(made, '', '2027-02-01') === '' && kosmeNowText(old, '', '2027-01-02') === '' && kosmeNowText(old, 'x', '2027-02-01').includes('다시 낼 수 있어요') && kosmeNowText(old, 'x', '2027-05-01') === '')
}
