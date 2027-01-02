/**
 * D-1117 같은 업종 중소기업의 숫자 — 표가 말이 되나 · 업종을 틀리게 읽지 않나 · 견줄 수 없는 것은 비우나 · 묻는 말.
 * 업종 읽기를 고치면 `npm run test:peers` — 표준산업분류의 제조업 이름 480개를 다른 갈래로 읽으면 빨갛다(넓게 '제조업' 으로 읽는 것은 괜찮다).
 */
import type { ClientOpsRecord } from '../../types/clientOps'
import { finKakao, finSay, buildFinSheet } from '../finCompare'
import { finYearsOf } from '../finYears'
import { normalizeClientOps } from '../clientOpsService'
import { factsAsked } from '../ruleFacts'
import { RULE_WORDS } from '../aiAssist/ruleWords'
import { makesOf, PEER_CODES, PEER_SOURCE, peerFactLine, peerFits, peerNote, peerOf, peerPick, peerRow, peerTable } from '../peers'
import { KSIC_MAKE } from './ksicMake'

let passed = 0
let failed = 0
function check(name: string, ok: boolean, detail: unknown = ''): void {
  if (ok) passed += 1
  else {
    failed += 1
    console.log(`FAIL ${name} — ${(typeof detail === 'string' ? detail : JSON.stringify(detail))?.slice(0, 900)}`)
  }
}
const rec = (over: Record<string, unknown> = {}): ClientOpsRecord =>
  normalizeClientOps({ id: 'p1', companyName: '한빛정밀(주)', representativeName: '김한빛', businessNumber: '123-81-67890', status: 'active', businessCategory: '제조업', businessItem: '자동차부품', ...over } as never)
const line = (year: number, value: string) => ({ id: `fy${year}`, group: 'identity', label: `결산 ${year}년`, value })
const TWO = [line(2026, '매출 20억원 · 영업이익 1억원 · 이자비용 2,000만원 · 순이익 5,000만원 · 자산 10억원 · 부채 4억원 — 재무제표'), line(2025, '매출 16억원 · 영업이익 8,000만원 · 이자비용 2,000만원 · 순이익 4,000만원 · 자산 9억원 · 부채 4억원 — 재무제표')]

/* 표 */
check('표 1 업종 41개 · 이름 · 코드가 겹치지 않는다', PEER_CODES.length === 41 && new Set(PEER_CODES.map(([c]) => c)).size === 41 && new Set(PEER_CODES.map(([, l]) => l)).size === 41)
check('표 2 원문에서 눈으로 읽은 값 — 전산업 · 제조업 · 금속가공 · 음식점 · 정보통신(2025년)', [['ALL', 2.84, 155.2], ['C10-34', 3.57, 108.31], ['C25', 4.12, 113.78], ['I55-56', 3.84, 293.86], ['J58-63', -1.42, 153.56]].every(([c, m, d]) => peerRow(String(c))?.margin === m && peerRow(String(c))?.debt === d))
check('표 3 셀 수 없는 칸은 비운다 — 광업 부채비율(자본이 음수) · 업종 합계가 영업손실인 곳의 이자보상', peerRow('B05-08')?.debt === null && peerRow('J58-63')?.cover === null && peerRow('C21')?.cover === null)
check('표 4 그 해 것 · 없는 해(2026년)면 가장 새것 · 모르는 코드는 없음', peerRow('ALL', 2024)?.margin === 3.03 && peerRow('ALL', 2026)?.year === 2025 && peerRow('ALL', 2021)?.year === 2023 && peerRow('C12') === null)

/* 업종 */
{
  const wrong: string[] = []
  let narrow = 0
  let all = 0
  for (const [code, names] of Object.entries(KSIC_MAKE))
    for (const name of names.split(' | '))
      for (const item of [name, name.replace(/\s*(?:제조|생산|가공)?업\s*$/, '')]) {
        all += 1
        const got = peerPick(rec({ businessItem: item })).code
        if (got === code) narrow += 1
        else if (got !== 'C10-34' && got) wrong.push(`${code} ${item} → ${got}`)
      }
  check(`업종 1 표준산업분류 제조업 이름 ${all}가지 — 다른 갈래로 읽은 것 0(맞게 좁힌 것 ${narrow})`, wrong.length === 0 && narrow >= all * 0.3, wrong.slice(0, 20))
}
const ITEMS: readonly (readonly [string, string, string])[] = [
  ['제조업', '금속가공', 'C25'], ['제조업', '자동차부품', 'C30'], ['제조업', '산업용기계', 'C29'], ['제조업', '플라스틱사출', 'C22'], ['제조업', '사출금형', 'C29'], ['제조업', '화장품', 'C20'], ['제조업', '식품', 'C10'], ['제조업', '식품기계', 'C29'],
  ['제조업', '전자부품', 'C26'], ['제조업', 'LED조명', 'C28'], ['제조업', '반도체장비', 'C29'], ['제조업', '의료기기', 'C27'], ['제조업', '골판지상자', 'C17'], ['제조업', '인쇄물', 'C18'], ['제조업', '인쇄회로기판', 'C26'], ['제조업', '간판', 'C33'], ['제조업', '가구', 'C32'],
  // 어느 갈래인지 이름만으로 모르는 것 — 제조업 전체
  ['제조업', '기계부품', 'C10-34'], ['제조업', '정밀부품', 'C10-34'], ['제조업', '마스크', 'C10-34'], ['제조업', '태양광 모듈', 'C10-34'], ['제조업', '금속가공, 산업용기계', 'C10-34'], ['제조업', '반도체부품', 'C10-34'], ['제조업', '', 'C10-34'],
  // 끝 낱말이 만드는 것이다 — 앞은 꾸미는 말(독립 검토가 찾은 것)
  ['제조업', '화장품 용기', 'C10-34'], ['제조업', '화장품 브러시', 'C10-34'], ['제조업', '음료용 캔', 'C10-34'], ['제조업', '소주병', 'C10-34'], ['제조업', '생수 통', 'C10-34'], ['제조업', '제과점용 오븐', 'C10-34'], ['제조업', '케이블 트레이', 'C10-34'],
  ['제조업', 'CCTV 폴대', 'C10-34'], ['제조업', '모니터 거치대', 'C10-34'], ['제조업', '컴퓨터 책상', 'C10-34'], ['제조업', '안경 케이스', 'C10-34'], ['제조업', '광학필름', 'C10-34'], ['제조업', '유리 온실', 'C10-34'], ['제조업', '콘크리트 거푸집', 'C10-34'],
  ['제조업', '매트리스 커버', 'C10-34'], ['제조업', '화학섬유', 'C20'], ['제조업', '가죽 원단', 'C15'], ['제조업', '비료 살포기', 'C10-34'], ['제조업', '펌프 수리', 'C34'], ['제조업', '유기농 화장품', 'C20'], ['제조업', '자동차부품 임가공', 'C30'], ['제조업', '화장품, 마스크팩 용기', 'C10-34'],
  // 통계에 없는 일이 섞이면 묻는다(고르기)
  ['보건업, 도매 및 소매업', '한의원, 건강식품', ''], ['서비스, 도소매', '미용실, 화장품', ''], ['서비스업', '자동차정비, 부품판매', ''], ['서비스업, 제조업', '세탁, 세제', ''], ['금융 및 보험업, 부동산업', '대부업, 부동산임대', ''], ['금융업, 서비스업', '보험대리점, 경영컨설팅', ''],
  ['사회복지서비스업, 음식점업', '요양원, 급식', ''], ['교육 서비스업', '어린이집', ''], ['전문, 과학 및 기술서비스업', '의약학 연구개발업', ''], ['농업, 임업 및 어업', '양식어업', ''], ['부동산업 및 임대업', '건설장비 임대', ''], ['도매 및 소매업', '프랜차이즈 본부, 식자재 유통', ''],
  ['건설업', '실내건축', 'F41-42'], ['도매업', '식자재', 'G45-47'], ['도소매업', '의료기기', 'G45-47'], ['음식점업', '한식', 'I55-56'], ['음식점업', '커피전문점', 'I55-56'], ['정보통신업', '소프트웨어 개발', 'J58-63'], ['운수업', '화물운송', 'H49-52'],
  ['서비스업', '경영컨설팅', 'M71-73'], ['교육서비스업', '보습학원', 'P85'], ['부동산업', '임대', 'L68'],
  // 표에 없는 업종 — 견주지 않는다(고르게 둔다)
  ['서비스업', '미용실', ''], ['보건업', '치과의원', ''], ['', '', ''],
]
for (const [cat, item, want] of ITEMS) check(`업종 2 ${cat || '(빈칸)'} · ${item || '(빈칸)'} → ${want || '고르기'}`, peerPick(rec({ businessCategory: cat, businessItem: item })).code === want, peerPick(rec({ businessCategory: cat, businessItem: item })))
{
  const two = peerPick(rec({ businessCategory: '제조업, 도매업', businessItem: '금속가공, 철물' }))
  check('업종 3 두 가지 일이면 정하지 않고 후보 둘 · 골라 두면 그것', two.code === '' && two.options.join() === 'C25,G45-47' && peerPick(rec({ businessCategory: '제조업, 도매업', businessItem: '금속가공', peerCode: 'G45-47' })).code === 'G45-47', two)
  check('업종 4 이상한 값은 저장하지 않는다 · 표에 없는 코드는 고르지 않은 것', rec({ peerCode: '<b>' }).peerCode === undefined && rec({ peerCode: 'C99' }).peerCode === 'C99' && !peerPick(rec({ peerCode: 'C99' })).chosen)
}

/* 나란히 */
{
  const years = finYearsOf(rec({ customFields: TWO }))
  const t = peerTable('C30', years[0], years[1])
  check('나란히 1 영업이익률 5.0% · 부채비율 67% · 매출 증가율 25.0% · 이자 5.0배 — 같은 업종은 표 그대로', JSON.stringify(t?.lines.map((l) => [l.mine, l.peer])) === JSON.stringify([['5.0%', '3.2%'], ['67%', '138%'], ['25.0%', '3.8%'], ['5.0배', '2.1배']]), t?.lines)
  check('나란히 2 우리 회사 2026년 · 같은 업종 2025년 · 2024년 결산이면 2024년 것', t?.year === 2026 && t.peer.year === 2025 && peerTable('C30', { ...years[0], year: 2024 })?.peer.year === 2024)
  const loss = peerTable('C30', { ...years[0], values: { ...years[0].values, operatingProfit: -10_000_000, totalLiabilities: 1_200_000_000 } }, years[1])
  check('나란히 3 영업손실 · 자본이 없는 회사 — 셀 수 없는 줄은 뺀다', loss?.lines.map((l) => l.key).join() === 'margin,growth' && loss.lines[0].mine === '-0.5%', loss?.lines)
  check('나란히 4 매출만 아는 해 · 소득금액증명 · 열두 달이 아닌 해의 증가율은 견주지 않는다', peerTable('C30', { year: 2026, values: { revenue: 1e9 }, source: '부가세 증명' }, years[1]) === null && peerTable('C30', { year: 2026, values: { revenue: 1e9, operatingProfit: 1e8 }, source: '소득금액증명' }) === null && !peerTable('C30', { ...years[0], months: 7 }, years[1])?.lines.some((l) => l.key === 'growth'))
  check('나란히 5 광업은 부채비율 줄이 없다', peerTable('B05-08', years[0], years[1])?.lines.every((l) => l.key !== 'debt') === true)
  const tiny = peerTable('C30', { ...years[0], values: { ...years[0].values, operatingProfit: -500_000 } }, years[1])
  const huge = peerTable('C30', { ...years[0], values: { ...years[0].values, totalAssets: 1_000_000_001, totalLiabilities: 1_000_000_000, interest: 1000 } }, years[1])
  check('나란히 5-1 아주 작은 손실은 0.0%(-0.0% 아님) · 끝없이 큰 값은 넘음으로', tiny?.lines.find((l) => l.key === 'margin')?.mine === '0.0%' && huge?.lines.find((l) => l.key === 'debt')?.mine === '1,000% 넘음' && huge.lines.find((l) => l.key === 'cover')?.mine === '100배 넘음', [tiny?.lines, huge?.lines])
  check('나란히 5-2 올해 것이 부가세 증명뿐이면 재무제표가 있는 해로 · 법인인지 모르면 견주지 않는다', peerOf('C30', [{ year: 2027, values: { revenue: 2e9 }, source: '부가세 증명' }, ...years])?.year === 2026 && !peerFits(rec({ companyName: '온누리식당', businessNumber: '' })))
  check('나란히 6 개인사업자와는 견주지 않는다(법인만 센 통계)', peerFits(rec()) && !peerFits(rec({ companyName: '온누리식당', businessNumber: '123-05-67890' })))
  const r = rec({ customFields: TWO })
  const s = buildFinSheet(r)!
  const [on, off] = [finKakao(s, '김한빛 대표님', '', t), finKakao(s, '김한빛 대표님', '')]
  check('나란히 7 카톡 글 — 넣으면 출처까지 · 안 넣으면 예전 그대로 · 좋다 · 나쁘다는 말 0', on.includes('- 부채비율: 우리 회사 67% · 같은 업종 138%') && on.includes(PEER_SOURCE) && !/같은 업종|한국은행/.test(off) && !/좋|나쁘|양호|우수|위험|등급|가능/.test(on.replace(off, '') + peerNote(t!)), on)
  const say = finSay(r, '2027-04-10')
  check('나란히 8 말하기 대본에도 한 줄 — 업종을 모르면 없음', say.some((x) => /자동차 · 부품 제조업 중소기업 전체로 보면 영업이익률은 3\.2%, 부채비율은 138%이고, 대표님 회사는 5\.0%, 67%입니다\(한국은행, 2025년\)/.test(x)) && !finSay(rec({ customFields: TWO, businessCategory: '', businessItem: '' }), '2027-04-10').some((x) => x.includes('한국은행')), say)
}

/* 묻는 말 → AI 에 같이 보내는 기준 */
const ASKS: readonly (readonly [string, RegExp | null])[] = [
  ['제조업 평균 부채비율이 얼마야', /^제조업 중소기업 184,896곳.*부채비율 108%/],
  ['건설업은 영업이익률이 보통 몇 %야', /^건설업 중소기업.*영업이익률 2\.9%/],
  ['음식점 업종 이익률 평균 알려 줘', /^숙박 · 음식점업 중소기업.*영업이익률 3\.8%/],
  ['도매업체들 부채비율 평균이 어느 정도야', /^도매 · 소매업 중소기업.*부채비율 124%/],
  ['중소기업 평균 영업이익률이 몇 프로야', /^중소기업 전체.*영업이익률 2\.8%/],
  ['화장품 제조업 평균 이익률', /^화학제품 제조업 중소기업.*영업이익률 5\.5%/],
  ['금속가공 공장은 부채비율이 보통 얼마나 돼', /^금속가공제품 제조업 중소기업.*부채비율 114%/],
  ['2023년 제조업 평균 영업이익률 얼마야', /\(법인만 · 2023년\)/],
  ['제조업이랑 도매업 평균 부채비율 비교해 줘', /제조업 중소기업.*도매 · 소매업 중소기업/],
  // 업종을 못 읽었으면 전체 숫자로 대신하지 않는다
  ['미용실 평균 이익률 얼마야', null], ['치과는 영업이익률이 보통 몇 %야', null], ['세탁소 업종 평균 마진', null], ['약국 평균 이익률', null], ['동종업계 평균 이자보상배율', null], ['우리 업종 평균 부채비율', null], ['조선업 평균 부채비율', null],
  // 대출 · 자격 기준 · 다른 지표 · 다른 해 · 법인이 아닌 곳
  ['부채비율이 보통 몇 %면 대출이 돼', null], ['은행은 부채비율을 보통 얼마까지 봐', null], ['중진공 업종별 융자제한 부채비율', null], ['벤처인증 받으려면 이익률이 평균 얼마여야 해', null], ['제조업 평균 순이익률', null], ['제조업 매출총이익률 평균', null],
  ['개인사업자 평균 이익률', null], ['대기업 평균 부채비율', null], ['2019년 제조업 평균 영업이익률', null], ['이익률이 가장 높은 업종이 어디야', null], ['원가에 마진 30% 붙이면 보통 얼마야', null], ['은행이 보는 부채비율 보통 얼마', null],
  ['우리 회사 부채비율 알려 줘', null],
  ['부채비율이 뭐야', null],
  ['평균 급여가 얼마야', null],
]
for (const [q, want] of ASKS) {
  const got = peerFactLine(q)
  check(`묻기 ${q}`, want ? want.test(got) : got === '', got)
  if (want) {
    const f = factsAsked(q, '2027-01-02', { basic: true }).filter((x) => x.source === PEER_SOURCE)
    check(`묻기 ${q} — AI 에 같이 가는 기준 한 줄 · 구독 고객도`, RULE_WORDS.test(q) && f.length === 1 && f[0].line.includes('한국은행') && f[0].line.length <= 300, f)
  }
}

/* 두 번째 독립 검토 — 앞에 붙은 재료 · 쓰임새 */
for (const [item, want] of [
  ['플라스틱 파렛트', 'C22'], ['플라스틱 팔레트', 'C22'], ['철제 파렛트', 'C10-34'], ['철재 팔레트', 'C10-34'], ['목재 파렛트', 'C16'], ['PVC 샷시', 'C22'], ['플라스틱 샷시', 'C22'], ['알루미늄 샷시', 'C25'],
  ['골판지 원단', 'C10-34'], ['종이 원단', 'C10-34'], ['필름 원단', 'C10-34'], ['비닐 원단', 'C10-34'], ['면 원단', 'C13'], ['종이 가방', 'C10-34'], ['종이 쇼핑 가방', 'C10-34'], ['가죽 가방', 'C15'],
  ['유리 섬유', 'C10-34'], ['탄소 섬유', 'C10-34'], ['광섬유', 'C10-34'], ['인조 가죽', 'C10-34'], ['합성 가죽', 'C10-34'], ['플라스틱 타일', 'C22'], ['고무 타일', 'C10-34'], ['카페트 타일', 'C10-34'], ['금속 타일', 'C10-34'], ['도자기 타일', 'C23'],
  ['의료용 침대', 'C10-34'], ['병원 침대', 'C10-34'], ['치과용 가구', 'C10-34'], ['재생 플라스틱', 'C10-34'], ['철도 차량 시트', 'C10-34'], ['섬유 인쇄', 'C10-34'], ['전기 이불', 'C10-34'],
  ['플라스틱 용기', 'C22'], ['화학섬유', 'C20'], ['유리 제품', 'C23'], ['종이 상자', 'C17'], ['의료기기', 'C27'],
] as const) check(`재료 '${item}' → ${want}`, makesOf(item) === want, makesOf(item))
  // 낱말 조각이 걸리던 것 · 낱말은 같아도 다른 것(D-1119 독립 검토) — 모르면 제조업 전체
  for (const [item, want] of [
    ['귀금속 제품', 'C33'], ['귀금속가공', 'C33'], ['귀금속', 'C33'], ['귀금속 및 장신구', 'C33'], ['비철금속', 'C24'], ['금속가공', 'C25'], ['비금속제품', 'C10-34'],
    ['도너트', 'C10-34'], ['코코너트', 'C10-34'], ['피너트', 'C10-34'], ['볼트, 너트', 'C25'], ['볼트너트', 'C25'], ['로보트', 'C10-34'], ['산업용 로보트', 'C10-34'], ['모터보트', 'C31'], ['보트', 'C31'],
    ['반지류', 'C10-34'], ['전지류', 'C10-34'], ['지류', 'C17'], ['포장류', 'C10-34'], ['침장류', 'C10-34'], ['장류', 'C10'], ['고추장류', 'C10'],
    ['텐트 봉제', 'C10-34'], ['천막 봉제', 'C10-34'], ['카펫 타일', 'C10-34'], ['견과류 너트', 'C10-34'], ['볼트 너트', 'C25'],
    ['막걸리 주조', 'C10-34'], ['막걸리', 'C11'], ['알루미늄 주조', 'C24'], ['에어커튼', 'C10-34'], ['커튼', 'C13'], ['데코타일', 'C10-34'], ['매장 디스플레이', 'C10-34'], ['POP 디스플레이', 'C10-34'],
    ['파렛트', 'C10-34'], ['목재 파렛트', 'C16'], ['가방 봉제', 'C10-34'], ['신발 봉제', 'C10-34'], ['커튼 봉제', 'C10-34'], ['의류 봉제', 'C14'], ['봉제', 'C14'], ['혈액 펌프', 'C10-34'], ['보일러 수리', 'C10-34'],
  ] as const) check(`조각 '${item}' → ${want}`, makesOf(item) === want, makesOf(item))
check('AI 물음 — 말한 두 해 모두', (peerFactLine('2025년이랑 2024년 제조업 평균 영업이익률 비교').match(/20\d\d년/g) ?? []).join() === '2025년,2024년', peerFactLine('2025년이랑 2024년 제조업 평균 영업이익률 비교'))
for (const q of ['편의점 평균 마진율', '의류 쇼핑몰 평균 마진율 얼마야', '음식점 재료비 마진 보통 몇 % 남아', '미용실이랑 식당 평균 이익률 비교']) check(`AI 물음 '${q}' — 붙이지 않는다`, peerFactLine(q) === '', peerFactLine(q))

console.log(`\npeers: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
