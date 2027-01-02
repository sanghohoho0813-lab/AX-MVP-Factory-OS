/**
 * D-1092 곧 열리는 지원사업 — 2027년 상반기에 접수가 열리는 사업을 미리 알고, 맞는 업체와 먼저 준비한다.
 *
 * 예전에는 공고가 '접수 중' 이 된 뒤에야 맞는 업체가 보였다. 접수 기간이 2주뿐인 사업이 많아 그때 서류를 부탁하면 늦는다.
 * 정부는 12월 말에 한 해 계획(통합공고)을 먼저 낸다 — 거기 적힌 때 · 자격을 표로 두고, 업체 기록과 맞춰 본다.
 *
 *  - 표는 중소벤처기업부 공고 원문에서 확인한 것만(공고 번호 · 날짜를 같이). 날짜가 없으면 달만 말한다 — 날짜를 지어내지 않는다.
 *  - 기업마당에 그 사업의 진짜 공고가 올라오면: 접수 전이면 그 공고의 날짜 · 주소로 바꾸고, 접수 중이면 여기서는 뺀다(공고 목록이 보여 준다).
 *  - 자격 칸으로 못 가르는 조건(수출 실적 · 함께할 회사 …)은 '확인할 것' 으로 남는다 — 그런 사업은 '조건 맞음' 이라고 하지 않는다.
 *  - 업력 · 나이는 오늘이 아니라 접수가 열리는 때로 본다(지금 6년 11개월인 회사는 3월에는 7년이다).
 *  - 폐업 · 경영위기 대상 사업은 기록에 그 말이 있는 업체에만(먼저 꺼내지 않는다).
 * 규칙 계산(AI 아님) · 순수 함수. 전문 모듈이라 구독 고객 계정에는 부르는 쪽이 주지 않는다.
 */
import type { ClientOpsRecord } from '../../types/clientOps'
import { NO_RULES, daysBetween, deadlineOf, industryClasses, matchGrant, profileLacks, verdictRank, type CompanyProfile, type GrantCategory, type GrantMatch, type GrantNotice, type GrantRules } from './grantMatch'
import { profileOfRecord } from './grantProfile'
import type { GrantClient } from './grantView'
import { rejectedTwinOf } from './grantRetry'
import { applicationFor, isTwoTrack } from './grantApply'
import { josa } from '../../lib/josa'

export const SEASON_ID = 'season:'
/** 표를 만든 날 — 정부 통합공고가 모두 나온 날 뒤로만 쓴다(그 전 날짜로 보면 모르던 일이다) */
export const SEASON_ON = '2026-12-31'
export const SEASON_WORD = '2027년 상반기'

/** 자격 글에서 읽을 업체 — 업종 갈래 · 기록에 적힌 말 */
interface Who {
  p: CompanyProfile
  cls: string[]
  /** 업종 · 업무 이름 · 메모에 적힌 글 */
  said: string
}

interface SeasonProgram {
  key: string
  /** 고객도 읽는 이름 — 공고 이름에 그대로 들어 있는 말로(진짜 공고가 나오면 이 이름으로 잇는다) */
  title: string
  category: GrantCategory
  operator?: string
  /** 공고에 날짜가 있을 때 */
  from?: string
  to?: string
  toTime?: string
  /** 달만 적힌 것 — '접수' 가 열리는 달인지 '공고' 가 나오는 달인지 */
  month?: string
  monthTo?: string
  monthWord?: '접수' | '공고'
  /** 예산이 떨어질 때까지 */
  untilSpent?: boolean
  amount: string
  target: string
  rules: Partial<GrantRules>
  /** 이 업체에 꺼낼 만한가(없으면 자격 칸만 본다) */
  who: (w: Who) => boolean
  /** 자격 칸으로 못 가르는 조건 — 글로 물을 것 */
  ask?: (w: Who) => string[]
  docs?: string[]
  prep?: string[]
  blocks: string[]
  /** 진짜 공고를 알아보는 낱말 */
  find: RegExp
  /** 중소벤처기업부 게시글 번호(다른 부처 공고는 기업마당 번호 'PBLN_…') */
  post: string
  doc: string
  /** 중소벤처기업부가 아닌 사업 — 낸 곳 · 그 공고를 알아보는 기관 이름 */
  agency?: string
  by?: RegExp
}

const NOT_CAPITAL = ['부산', '대구', '광주', '대전', '울산', '세종', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주']
const has = (w: Who, ...c: string[]): boolean => c.some((x) => w.cls.includes(x))
const makes = (w: Who): boolean => has(w, '제조')
/** 적힌 글을 마디로 — 한 마디 안에서만 뜻을 본다 */
const bits = (w: Who): string[] => w.said.split(/[.!?;\n]|\s·\s/)
/** 안 한다 · 접었다 · 관심 없다는 마디(하고 싶다 · 준비한다가 같이 있으면 아니다) */
const OFF = /안\s*(?:해|함|한|하)|않|아님|아니|관심\s*(?:이\s*)?없|없(?:음|다|대|어|습|는|고)|접(?:음|었|은|고)|그만|중단|포기|끊/
const WANT = /싶|관심\s*(?:이\s*)?있|생각\s*(?:이\s*)?있|계획\s*(?:이\s*)?있|준비|하려|할\s*예정|검토/
const exports_ = (w: Who): boolean => bits(w).some((b) => /수출|해외\s*(?:판매|진출|바이어|인증)|아마존/.test(b) && (!OFF.test(b) || WANT.test(b)))
/** 대표님 본인의 폐업 이야기 — 거래처 · 아는 분의 폐업은 아니다 */
const shut = (w: Who): boolean => bits(w).some((b) => /폐업|재창업|다시\s*창업|재도전/.test(b) && !/거래처|고객사|납품처|매입처|협력사|경쟁|원청|하청|지인|친구|아는\s*(?:분|사람|형|동생)|옆|이웃|남편|아내|배우자|아버|어머|(?:업체|회사|가게|공장)(?:가|이)\s/.test(b) && !/폐업\s*(?:은\s*)?(?:안|아니|아님|없|한\s*적\s*없)/.test(b))
/** 연구개발 과제를 꺼낼 만한 회사 — 연구소 · 벤처 · 이노비즈 가운데 하나가 기록에 있다(기계 가공 · 사무소에 연구과제를 권하지 않게) */
const develops = (w: Who): boolean => w.p.certs.includes('lab') || w.p.certs.includes('venture') || w.p.certs.includes('innobiz')
/** 직원이 n명 넘는 회사만 — 모르면 들인다 */
const atLeast = (w: Who, n: number): boolean => w.p.employees === null || w.p.employees.hi >= n
/** 매장 · 음식점은 창업 사업화 과제를 먼저 꺼내지 않는다 */
const notShop = (w: Who): boolean => !has(w, '음식·숙박')
const anyone = (): boolean => true

const TAX = '국세 · 지방세 체납'
const SHUT = '휴업 · 폐업'
const RND_BLOCKS = [TAX, '부채비율 1,000% 이상 또는 자본전액잠식(최근 결산)', '중소기업 기술개발 과제를 최근 7년에 5번 이상, 또는 2020년부터 7번 이상 한 회사']
/** 개방협력형 공고(제2026-699호)에 적힌 예외 — 다른 사업은 개별 공고가 나온 뒤에 */
const OPEN_BLOCKS = [TAX, '부채비율 1,000% 이상 또는 자본전액잠식(최근 결산 — 창업 3년이 안 된 회사는 예외)', RND_BLOCKS[2]]
const RND_PREP = ['IRIS(범부처 연구지원 시스템) 회원가입 · 연구자마다 국가연구자번호', '기업 범용 공동인증서']
const FACTORY_DOCS = ['사업자등록증명', '재무제표', '국세 납세증명서', '지방세 납세증명서', '중소기업확인서', '공장등록증명서']
const FACTORY_PREP = ['함께 신청할 공급기업 정하기(컨소시엄)', '견적서 1부 · 비교견적 1부 이상', '제조 공정 영상(2분 안)', '스마트공장 사업관리 누리집(smart-factory.kr) 회원가입']
const FACTORY_BLOCKS = [SHUT, TAX, '금융기관 채무불이행', '숙박 · 음식점 · 유흥업']
const R681 = '제2026-681호(2026.12.23 · 연구개발 통합공고)'
const R693 = '제2026-693호(2026.12.24 · 창업지원 통합공고)'
const R702 = '제2026-702호(2026.12.29 · 소상공인 지원사업 통합공고)'
const R667 = '제2026-667호(2026.12.11 · 수출지원 통합공고)'
const LATER_AMOUNT = '금액은 사업 공고에서'

export const SEASON_PROGRAMS: readonly SeasonProgram[] = [
  {
    key: 'export-growth-1',
    title: '수출성장패키지 1차',
    category: 'export',
    operator: '중소벤처기업진흥공단',
    from: '2026-12-30',
    to: '2027-01-15',
    toTime: '17:00',
    amount: '수출 단계별 5천만 ~ 1억 2천만원(보조율 60 ~ 80%)',
    target: '중소기업(내수기업 · 수출기업)',
    rules: { sizes: ['small', 'micro'] },
    who: (w) => makes(w) || exports_(w),
    ask: (w) => (makes(w) ? ['해외에 팔 제품 · 수출 계획이 있는지'] : ['직접 만든 제품(제조 매출)이 있는지 — 단순 유통 · 무역상사는 안 돼요']),
    docs: ['재무제표', '국세 납세증명서', '지방세 납세증명서', '중소기업확인서'],
    prep: ['고비즈코리아 가입 · 기업 공동인증서(개인 인증서는 안 돼요)'],
    blocks: [SHUT, TAX, '단순 유통기업 · 무역상사(제조 매출이 있으면 가능)', '다른 부처 · 지자체 수출바우처를 받는 중'],
    find: /수출성장패키지/,
    post: '1073765',
    doc: '제2026-700호(2026.12.29)',
  },
  {
    key: 'global-1000',
    title: '글로벌 강소기업 1,000+ 프로젝트',
    category: 'export',
    operator: '중소벤처기업진흥공단',
    from: '2026-12-30',
    to: '2027-01-15',
    toTime: '17:00',
    amount: '지정되면 수출성장패키지 8천만 ~ 1억 2천만원(정책자금 · 연구개발 우대는 강소 단계부터)',
    target: '2026년 수출 실적이 10만 달러 이상인 중소기업',
    rules: { sizes: ['small', 'micro'] },
    who: exports_,
    ask: () => ['2026년 수출 실적이 10만 달러 이상인지'],
    docs: ['재무제표', '국세 납세증명서', '지방세 납세증명서', '중소기업확인서', '수출실적증명원'],
    blocks: [SHUT, TAX, '단순 유통기업 · 무역상사(제조 매출이 있으면 가능)', '이미 지정되어 기간이 남은 회사'],
    find: /글로벌\s*강소기업/,
    post: '1073766',
    doc: '제2026-701호(2026.12.29)',
  },
  {
    key: 'export-voucher-trade',
    title: '산업통상부 수출바우처(긴급대응 · 산업패키지)',
    category: 'export',
    agency: '산업통상부',
    operator: '대한무역투자진흥공사(KOTRA)',
    from: '2026-12-21',
    to: '2027-01-08',
    toTime: '18:00',
    amount: '바우처 발급액 최대 1억 5천만원(그 가운데 나랏돈 70% · 회사 부담 30%)',
    target: '2025년부터 미국 수출 실적이 있거나 유럽 · 영국 수출에 어려움을 겪는 회사, 또는 전략산업(첨단제조 · 소비재 · 디지털 · 기후에너지) 회사',
    rules: { sizes: ['small', 'micro'] },
    who: exports_,
    ask: () => ['미국 수출 실적이 있는지, 또는 전략산업 분야인지'],
    docs: ['중소기업확인서', '표준재무제표증명원(최근 3개년)', '4대보험 가입자명부', '국세 납세증명서', '지방세 납세증명서'],
    prep: ['회사소개서 · 제품 카탈로그', '공동인증서(발급에 2 ~ 3일)'],
    blocks: [SHUT, TAX, '단순 무역상사 · 유통기업 · 수출플랫폼 기업', '다른 부처 · 지자체 수출바우처를 받는 중'],
    find: /긴급대응\s*바우처|산업\s*\(?패키지\)?\s*바우처/,
    by: /산업통상|KOTRA|대한무역투자진흥공사/,
    post: 'PBLN_000000000128485',
    doc: '제2026-756호 · 제2026-757호(2026.12.21)',
  },
  {
    key: 'export-star',
    title: 'K-수출스타 500',
    category: 'export',
    agency: '산업통상부',
    operator: '대한무역투자진흥공사(KOTRA)',
    from: '2026-12-28',
    to: '2027-01-15',
    toTime: '18:00',
    amount: '사업비 2억 ~ 8억원(국고보조 70%)',
    target: '연간 수출 1천만 달러를 목표로 하는 수출 중소기업(최근 3년 평균 수출 1,500만 달러 미만)',
    rules: { sizes: ['small'] },
    who: (w) => exports_(w) && w.p.employees !== null && atLeast(w, 20),
    ask: () => ['연간 수출 1천만 달러를 목표로 할 만한 수출 실적이 있는지'],
    docs: ['사업자등록증명'],
    blocks: [SHUT, TAX, '다른 수출바우처 협약이 끝나지 않은 회사(둘 다 신청은 되지만 하나만 뽑혀요)', '최근 3년 평균 수출액 1,500만 달러 이상'],
    find: /수출\s*스타\s*500/,
    by: /산업통상|KOTRA|대한무역투자진흥공사/,
    post: 'PBLN_000000000128581',
    doc: '제2026-790호(2026.12.28)',
  },
  {
    key: 'youth-ai-job',
    title: '청년 AI 첫 일자리 경력지원 사업',
    category: 'hr',
    agency: '고용노동부',
    operator: '한국산업인력공단',
    from: '2027-01-06',
    to: '2027-01-21',
    toTime: '18:00',
    amount: '뽑은 청년 1명에 월 최대 235만원(지원금 225만 + 멘토수당 10만)',
    target: '인공지능을 들이고 있거나 들일 예정인 10인 이상 기업(인공지능 공급기업은 5인 이상)이 관련 교육을 마친 미취업 청년을 뽑을 때',
    // 사람 수는 글(target)에 — '10명 이상, 인공지능 공급기업은 5명 이상' 을 한 칸에 넣으면 고객 글에 '5명 이상' 으로 나간다
    rules: {},
    who: (w) => w.p.employees !== null && w.p.employees.lo < 1000 && (atLeast(w, 10) || (has(w, '정보통신') && atLeast(w, 5))) && (makes(w) || has(w, '정보통신', '지식서비스', '도소매', '콘텐츠')),
    ask: () => ['인공지능을 업무에 들이고 있거나 들일 계획이 있는지', '인공지능 교육을 마친 청년을 새로 뽑을 생각이 있는지(월급 225만원 이상)'],
    docs: ['사업자등록증', '국세 납세증명서', '지방세 납세증명서', '4대보험 완납증명서'],
    prep: ['기업신용평가서(없으면 최저 등급으로 평가돼요)', '채용 · 멘토링 계획'],
    blocks: ['국세 · 지방세 · 고용보험료 체납', SHUT, '인력공급업 · 유흥업 · 대기업집단', '임금체불 · 중대재해로 명단이 공개된 회사', '단순 업무에 인공지능을 보조로만 쓰는 일자리'],
    find: /청년\s*AI\s*첫\s*일자리/,
    by: /고용노동부|산업인력공단/,
    post: 'PBLN_000000000128580',
    doc: '(2026.12.29 · 한국산업인력공단 모집)',
  },
  {
    key: 'green-cooler',
    title: '친환경 냉매사용기기 교체 지원사업',
    category: 'etc',
    agency: '기후에너지환경부',
    operator: '한국환경공단',
    from: '2026-12-21',
    to: '2027-01-22',
    toTime: '18:00',
    amount: '중소기업은 기기 값의 70%(기기마다 최대 10억원 · 회사마다 최대 30억원)',
    target: '10냉동톤 이상 냉장 · 냉동설비를 자연냉매(또는 온난화지수 150 미만 냉매) 기기로 바꾸는 중소 · 중견기업',
    rules: { sizes: ['small', 'micro'] },
    who: (w) => /냉동|냉장|저온\s*(?:창고|물류)|수산물?\s*(?:가공|유통)|육가공|축산\s*가공|식품\s*(?:제조|가공)|식료품\s*제조/.test(w.said),
    ask: () => ['10냉동톤 이상 냉장 · 냉동기를 쓰고 있고, 올해 바꿀 생각이 있는지'],
    docs: ['법인등기부등본', '사업자등록증', '법인인감증명서'],
    prep: ['견적서(두 곳 이상) · 사양서', '기기 설치 계획서'],
    blocks: [SHUT, TAX, '쓰던 기기를 폐기하지 않고 새로 더 다는 경우', '선정되기 전에 이미 계약한 경우'],
    find: /친환경\s*냉매/,
    by: /기후에너지환경부|환경부|한국환경공단/,
    post: 'PBLN_000000000128487',
    doc: '(2026.12.21 · 한국환경공단 공고)',
  },
  {
    key: 'robot',
    title: '로봇활용 제조혁신 지원사업',
    category: 'etc',
    from: '2026-12-11',
    to: '2027-01-21',
    toTime: '17:00',
    amount: '총사업비의 50%, 최대 2억 5천만원(191곳 안팎)',
    target: '국내 제조기업 중 중소 · 중견기업(로봇 공급기업과 함께)',
    rules: { industries: ['제조'], sizes: ['small', 'micro'] },
    who: makes,
    ask: () => ['로봇으로 바꿀 공정 · 함께할 공급기업이 있는지'],
    docs: FACTORY_DOCS,
    prep: FACTORY_PREP,
    blocks: FACTORY_BLOCKS,
    find: /로봇\s*활용\s*제조혁신/,
    post: '1073236',
    doc: '제2026-662호(2026.12.11)',
  },
  {
    key: 'automation',
    title: '공정자동화 구축 지원사업',
    category: 'etc',
    from: '2026-12-14',
    to: '2027-01-21',
    toTime: '17:00',
    amount: '총사업비의 50% 안, 최대 9천 5백만원(127곳 안팎)',
    target: '국내 제조기업 중 중소기업(자동화 공급기업과 함께)',
    rules: { industries: ['제조'], sizes: ['small', 'micro'] },
    who: makes,
    ask: () => ['자동화할 공정 · 함께할 공급기업이 있는지'],
    docs: [...FACTORY_DOCS, '법인등기부등본'],
    prep: FACTORY_PREP,
    blocks: [...FACTORY_BLOCKS, '흔히 파는 범용 · 기성 장비를 사거나 바꾸는 것'],
    find: /공정\s*자동화\s*구축/,
    post: '1073326',
    doc: '제2026-677호(2026.12.14 수정)',
  },
  {
    key: 'rnd-open-transfer',
    title: '개방협력형 기술개발(기술이전 · 구매연계)',
    category: 'rnd',
    from: '2027-01-18',
    to: '2027-02-01',
    toTime: '18:00',
    amount: '기술이전 1억원(9개월) · 구매연계 2년 6억원 안, 정부지원 75% 안',
    target: '공공연구기관 기술을 이전받을 예정이거나(아직 계약 전), 해외에서 사겠다는 계약이 있는 중소기업',
    rules: { sizes: ['small', 'micro'] },
    who: develops,
    ask: () => ['공공연구기관 기술을 이전받을 예정이거나, 해외 회사의 구매계약서(주문서 · 양해각서)가 있는지', '매출이나 고용이 3년 평균 5% 이상 늘었는지(아니면 기술평가 등급으로)'],
    docs: ['사업자등록증', '재무제표'],
    prep: [...RND_PREP, '기술이전 예정확인서(2026년 12월 29일 뒤 날짜만 돼요) 또는 해외 회사 구매계약서(정부지원금의 3배 이상)', '해외 회사 신용조사 보고서(한국무역보험공사 — 나오는 데 4주쯤)'],
    blocks: [...OPEN_BLOCKS, '기술이전 계약을 이미 했거나 끝난 경우', '성장성 확인 자료를 올리지 않은 경우'],
    find: /개방협력형\s*기술개발/,
    post: '1073844',
    doc: '제2026-699호(2026.12.29)',
  },
  {
    key: 'rnd-open-together',
    title: '개방협력형 기술개발(상생협력)',
    category: 'rnd',
    from: '2027-01-18',
    to: '2027-02-15',
    toTime: '18:00',
    amount: '2년 6억원 안, 정부지원 75% 안(투자기업도 현금을 함께 내요)',
    target: '대기업 · 공공기관 · 중견기업이 함께 투자하기로 한 중소기업',
    rules: { sizes: ['small', 'micro'] },
    who: develops,
    ask: () => ['대기업 · 공공기관 · 중견기업의 투자동의서를 받을 수 있는지'],
    docs: ['사업자등록증', '재무제표'],
    prep: [...RND_PREP, '투자기업의 투자동의서(공고 기간 안 날짜)'],
    blocks: OPEN_BLOCKS,
    find: /개방협력형\s*기술개발/,
    post: '1073844',
    doc: '제2026-699호(2026.12.29)',
  },
  {
    key: 'region-engine',
    title: '5극3특 성장엔진 사업화 지원사업',
    category: 'etc',
    from: '2027-01-11',
    to: '2027-01-22',
    toTime: '18:00',
    amount: '컨소시엄 1곳에 한 해 최대 5억원(최대 2년 10억원) · 회사 부담 20% 이상',
    target: '비수도권 지역주력산업 분야 중소기업 2곳 이상이 함께',
    rules: { sizes: ['small', 'micro'], regions: NOT_CAPITAL },
    who: (w) => makes(w) || develops(w),
    ask: () => ['회사 업종이 그 지역 주력산업인지', '같은 권역 중소기업 1곳 이상과 함께할 수 있는지', '매출이나 고용이 3년 평균 5% 이상 늘었는지(아니면 기술평가 점수로)'],
    docs: ['사업자등록증', '재무제표'],
    prep: ['같은 권역 중소기업과 컨소시엄', '지역주력산업 업종코드 확인'],
    blocks: [SHUT, TAX, '부채비율 1,000% 이상 또는 자본전액잠식(최근 결산)', '본사가 그 권역에 없는 회사(지사 · 공장만 있으면 안 돼요)', '이미 만들어 팔고 있는 제품', '성장성 확인 자료를 내는 데 동의하지 않은 경우'],
    find: /5극\s*3특/,
    post: '1073910',
    doc: '제2026-715호(2026.12.31 수정)',
  },
  {
    key: 'micro-emp-insurance',
    title: '소상공인 고용보험료 지원사업',
    category: 'hr',
    operator: '소상공인시장진흥공단',
    from: '2027-01-01',
    untilSpent: true,
    amount: '낸 자영업자 고용보험료의 50 ~ 80%를 최대 5년(월 최대 38,025원)',
    target: '자영업자 고용보험에 가입한 소상공인(가입하면서 같이 신청할 수 있어요)',
    rules: { sizes: ['micro'] },
    who: anyone,
    ask: () => ['대표님이 자영업자 고용보험에 가입했거나 가입할 생각이 있는지'],
    prep: ['자영업자 고용보험 가입(근로복지공단)'],
    blocks: ['만 65세 이상은 자영업자 고용보험(실업급여)에 새로 들 수 없어요', '신청한 달보다 앞선 보험료는 지원되지 않아요', '공동사업자는 한 사람만'],
    find: /소상공인\s*고용보험료/,
    post: '1073854',
    doc: '제2026-710호(2026.12.30)',
  },
  {
    key: 'overseas-cert-1',
    title: '해외규격인증획득지원 1차',
    category: 'export',
    month: '2027-01',
    monthWord: '접수',
    amount: '인증 비용의 50 ~ 70%, 회사마다 최대 1억원(인증을 받은 뒤 지원)',
    target: '전년도 직접 수출액 5천만 달러 미만 중소기업',
    rules: { sizes: ['small', 'micro'] },
    who: (w) => exports_(w) && (makes(w) || has(w, '도소매', '정보통신')),
    ask: () => ['해외 인증(CE · FDA 등)이 필요한 제품이 있는지'],
    blocks: [SHUT, TAX],
    find: /해외규격\s*인증/,
    post: '1073228',
    doc: R667,
  },
  {
    key: 'online-export',
    title: '글로벌 온라인시장진출',
    category: 'export',
    month: '2027-01',
    monthWord: '접수',
    amount: '5,000곳 안팎(회사마다 받는 금액은 사업 공고에서 정해요)',
    target: '중소기업(아마존 등 해외 쇼핑몰 입점 · 마케팅)',
    rules: { sizes: ['small', 'micro'] },
    who: (w) => exports_(w),
    ask: () => ['해외 쇼핑몰에 팔 제품이 있는지'],
    blocks: [SHUT, TAX],
    find: /글로벌\s*온라인\s*(?:시장|판로)/,
    post: '1073228',
    doc: R667,
  },
  {
    key: 'export-voucher-base',
    title: '수출기반바우처 1차',
    category: 'export',
    month: '2027-03',
    monthWord: '접수',
    amount: '회사마다 2천만원 안(보조율 80%)',
    target: '중소기업(내수기업 · 수출기업)',
    rules: { sizes: ['small', 'micro'] },
    who: exports_,
    ask: () => ['해외에 팔 제품 · 수출 계획이 있는지'],
    prep: ['고비즈코리아 가입'],
    blocks: [SHUT, TAX],
    find: /수출기반\s*바우처/,
    post: '1073228',
    doc: R667,
  },
  {
    key: 'smart-service',
    title: '중소기업 스마트서비스 지원사업',
    category: 'etc',
    month: '2027-02',
    monthWord: '공고',
    amount: '총사업비 약 1억 3,500만원의 50%(수도권) · 70%(비수도권)',
    target: '사업에 쓸 데이터가 있는 서비스업 중소기업',
    rules: { sizes: ['small', 'micro'], excludeIndustries: ['제조', '건설'] },
    who: (w) => has(w, '정보통신', '지식서비스', '도소매', '관광', '콘텐츠') && atLeast(w, 5),
    ask: () => ['고객 · 거래 · 운영 기록처럼 쓸 데이터가 쌓여 있는지(또는 모을 계획)'],
    prep: ['쓸 데이터(고객 · 거래 · 운영 기록) 정리'],
    blocks: ['데이터 구매비 · 사무용 소프트웨어 · PC와 서버 구입비는 지원되지 않아요'],
    find: /스마트\s*서비스\s*지원/,
    post: '1073770',
    doc: '제2026-703호(2026.12.29)',
  },
  {
    key: 'rnd-promising',
    title: '중소기업유망기술개발',
    category: 'rnd',
    month: '2027-02',
    monthWord: '접수',
    amount: '최대 2년 5억 2천만원 안, 정부지원 75% 안',
    target: '성장 잠재력이 있는 중소기업(전략기술 분야)',
    rules: { sizes: ['small', 'micro'] },
    who: develops,
    ask: () => ['개발할 기술이 전략기술 분야인지'],
    docs: ['사업자등록증', '재무제표'],
    prep: RND_PREP,
    blocks: RND_BLOCKS,
    find: /중소기업\s*유망\s*기술개발/,
    post: '1073557',
    doc: R681,
  },
  {
    key: 'rnd-export',
    title: '수출지향형 기술개발',
    category: 'rnd',
    month: '2027-02',
    monthWord: '접수',
    amount: '최대 2년 10억원 안, 정부지원 65% 안',
    target: '수출 유망 중소기업',
    rules: { sizes: ['small', 'micro'] },
    who: (w) => develops(w) && exports_(w),
    ask: () => ['수출 실적 기준(사업 공고에서)에 드는지'],
    docs: ['사업자등록증', '재무제표'],
    prep: RND_PREP,
    blocks: RND_BLOCKS,
    find: /수출지향형/,
    post: '1073557',
    doc: R681,
  },
  {
    key: 'rnd-startup',
    title: '창업성장기술개발(성장연계)',
    category: 'rnd',
    month: '2027-04',
    monthWord: '접수',
    amount: '최대 2년 4억 4천만원 안, 정부지원 75% 안',
    target: '업력 7년 이하 · 매출 20억원 미만 중소기업(신산업은 10년 이하)',
    rules: { withinYears: 7, maxRevenueM: 1999, sizes: ['small', 'micro'] },
    who: (w) => develops(w) || has(w, '정보통신') || (makes(w) && /개발|연구|기술/.test(w.said)),
    ask: () => ['개발할 기술 · 연구할 사람이 있는지'],
    docs: ['사업자등록증', '재무제표'],
    prep: RND_PREP,
    blocks: RND_BLOCKS,
    find: /창업성장\s*기술개발/,
    post: '1073557',
    doc: R681,
  },
  {
    key: 'researcher-young',
    title: '신진 연구인력 채용지원',
    category: 'hr',
    month: '2027-03',
    monthWord: '접수',
    amount: '뽑은 연구원 1명에 기준연봉의 55% 안, 최대 3년',
    target: '연구소나 연구개발전담부서가 있는 중소기업이 만 39세 이하 연구인력을 뽑을 때',
    rules: { certs: ['lab'], sizes: ['small', 'micro'] },
    who: (w) => w.p.certs.includes('lab'),
    ask: () => ['올해 연구원을 새로 뽑을 계획이 있는지'],
    docs: ['기업부설연구소 인정서', '사업자등록증', '재무제표'],
    prep: ['연구과제 접수 누리집 회원가입 · 국가연구자번호'],
    blocks: ['연봉이 기준(1년차 학사 3,200만 · 석사 4,100만 · 박사 5,000만원)보다 낮은 계약', TAX, '부채비율 1,000% 이상 또는 자본전액잠식(최근 결산)'],
    find: /신진\s*연구인력/,
    post: '1073557',
    doc: R681,
  },
  {
    key: 'researcher-senior',
    title: '고경력 연구인력 채용지원',
    category: 'hr',
    month: '2027-03',
    monthWord: '접수',
    amount: '뽑은 연구원 1명에 연봉의 45% 안(한 해 최대 5천만원), 최대 3년',
    target: '연구소나 연구개발전담부서가 있는 중소기업이 경력 연구인력을 뽑을 때',
    rules: { certs: ['lab'], sizes: ['small', 'micro'] },
    who: (w) => w.p.certs.includes('lab'),
    ask: () => ['경력이 긴 연구원(전문학사 16년 · 학사 14년 · 석사 10년 · 박사 5년 이상)을 뽑을 계획이 있는지'],
    docs: ['기업부설연구소 인정서', '사업자등록증', '재무제표'],
    prep: ['뽑을 사람의 연구 경력 증명'],
    blocks: [TAX, '부채비율 1,000% 이상 또는 자본전액잠식(최근 결산)'],
    find: /고경력\s*연구인력/,
    post: '1073557',
    doc: R681,
  },
  {
    key: 'rnd-region',
    title: '지역혁신선도기업육성',
    category: 'rnd',
    month: '2027-03',
    monthWord: '접수',
    amount: '지역마다 달라요(기업 역량강화는 24개월 · 한 해 2억원 안, 정부지원 70% 안)',
    target: '비수도권 14개 시 · 도의 지역 주력산업 중소기업',
    rules: { regions: NOT_CAPITAL, sizes: ['small', 'micro'] },
    who: develops,
    ask: () => ['회사 업종이 그 지역 주력산업이고, 그 지역에서 새로 뽑는 과제가 있는지'],
    docs: ['사업자등록증', '재무제표'],
    prep: RND_PREP,
    blocks: RND_BLOCKS,
    find: /지역혁신\s*선도기업/,
    post: '1073557',
    doc: R681,
  },
  {
    key: 'startup-early',
    title: '초기창업패키지',
    category: 'startup',
    operator: '창업진흥원',
    month: '2027-01',
    monthWord: '공고',
    amount: LATER_AMOUNT,
    target: '업력 3년 안의 창업기업',
    rules: { withinYears: 3, sizes: ['small', 'micro'] },
    who: notShop,
    prep: ['사업계획서(대표님이 직접)'],
    blocks: [],
    find: /초기창업패키지/,
    post: '1073556',
    doc: R693,
  },
  {
    key: 'startup-jump',
    title: '창업도약패키지',
    category: 'startup',
    operator: '창업진흥원',
    month: '2027-01',
    monthWord: '공고',
    amount: LATER_AMOUNT,
    target: '업력 3년 넘고 7년 안의 창업기업',
    rules: { minYears: 3, withinYears: 7, sizes: ['small', 'micro'] },
    who: notShop,
    prep: ['사업계획서(대표님이 직접)'],
    blocks: [],
    find: /창업도약패키지/,
    post: '1073556',
    doc: R693,
  },
  {
    key: 'startup-univ',
    title: '창업중심대학 창업기업 지원',
    category: 'startup',
    operator: '창업진흥원',
    month: '2027-01',
    monthTo: '2027-02',
    monthWord: '공고',
    amount: '최대 2억원(평균 7천 5백만원), 정부지원 70% 안',
    target: '업력 7년 안의 창업기업',
    rules: { withinYears: 7, sizes: ['small', 'micro'] },
    who: notShop,
    prep: ['사업계획서(대표님이 직접)'],
    blocks: [],
    find: /창업중심대학/,
    post: '1073556',
    doc: '제2026-693호 · 제2026-713호(창업지원 · 지역특화 통합공고)',
  },
  {
    key: 'startup-deep',
    title: '초격차 스타트업 프로젝트',
    category: 'startup',
    operator: '창업진흥원',
    month: '2027-01',
    monthWord: '공고',
    amount: LATER_AMOUNT,
    target: '업력 10년 안 · 전략 신산업 분야 창업기업',
    rules: { withinYears: 10, sizes: ['small', 'micro'] },
    who: (w) => w.p.certs.includes('venture') || w.p.certs.includes('lab'),
    ask: () => ['전략 신산업(인공지능 · 바이오 · 로봇 · 반도체 등) 분야인지'],
    prep: ['사업계획서(대표님이 직접)'],
    blocks: [],
    find: /초격차\s*스타트업/,
    post: '1073556',
    doc: R693,
  },
  {
    key: 'startup-again',
    title: '재도전성공패키지',
    category: 'startup',
    operator: '중소벤처기업진흥공단',
    month: '2027-01',
    monthWord: '공고',
    amount: LATER_AMOUNT,
    target: '폐업한 뒤 다시 창업한 지 7년 안의 대표님',
    rules: { withinYears: 7, sizes: ['small', 'micro'] },
    who: (w) => shut(w) && bits(w).some((b) => /재창업|다시\s*창업|폐업\s*(?:뒤|후|했|한)|재도전/.test(b)),
    ask: () => ['예전에 폐업한 기록이 있는지'],
    prep: ['사업계획서(대표님이 직접)'],
    blocks: [],
    find: /재도전성공패키지/,
    post: '1073556',
    doc: R693,
  },
  {
    key: 'startup-youth',
    title: '청년창업사관학교',
    category: 'startup',
    operator: '중소벤처기업진흥공단',
    month: '2027-03',
    monthWord: '공고',
    amount: LATER_AMOUNT,
    target: '만 39세 이하 · 창업 3년 안의 대표님',
    rules: { withinYears: 3, youthCeo: true, sizes: ['small', 'micro'] },
    who: notShop,
    prep: ['사업계획서(대표님이 직접)'],
    blocks: [],
    find: /청년창업사관학교/,
    post: '1073556',
    doc: R693,
  },
  {
    key: 'micro-smart-make',
    title: '소공인 스마트제조지원',
    category: 'etc',
    operator: '소상공인시장진흥공단',
    month: '2027-01',
    monthTo: '2027-02',
    monthWord: '접수',
    amount: '자동화 기기 · 소프트웨어 비용(1,000곳 안팎) · 한도는 사업 공고에서',
    target: '상시 직원 10명 미만 제조업',
    rules: { industries: ['제조'], maxEmployees: 9, sizes: ['micro'] },
    who: makes,
    blocks: [],
    find: /소공인\s*스마트\s*제조|스마트제조지원/,
    post: '1073760',
    doc: R702,
  },
  {
    key: 'micro-life',
    title: '소상공인 생활문화 혁신지원',
    category: 'etc',
    operator: '한국중소벤처기업유통원 · 소상공인시장진흥공단',
    month: '2027-01',
    monthTo: '2027-03',
    monthWord: '접수',
    amount: '제품 개발 → 사업화 → 판로를 묶어 지원(500곳 안팎)',
    target: '소상공인(소공인 포함)',
    rules: { sizes: ['micro'] },
    who: (w) => has(w, '제조', '도소매', '음식·숙박', '콘텐츠'),
    ask: () => ['새로 만들거나 고칠 제품 · 서비스가 있는지'],
    blocks: [],
    find: /생활문화\s*혁신/,
    post: '1073760',
    doc: R702,
  },
  {
    key: 'micro-restart',
    title: '희망리턴패키지 재기사업화',
    category: 'etc',
    operator: '소상공인시장진흥공단',
    month: '2027-01',
    monthTo: '2027-02',
    monthWord: '접수',
    amount: '최대 2천만원 · 경영진단 · 교육',
    target: '경영이 어려워졌거나 폐업(예정)한 소상공인',
    rules: { sizes: ['micro'] },
    who: (w) => shut(w) || bits(w).some((b) => /경영\s*위기|재기|정리하고\s*싶/.test(b)),
    ask: () => ['경영위기 기준(사업 공고에서)에 드는지'],
    blocks: [],
    find: /희망리턴패키지.*(?:재기\s*사업화|경영\s*개선|재창업)|재기\s*사업화/,
    post: '1073760',
    doc: R702,
  },
  {
    key: 'micro-local-goods',
    title: '유망 로컬기업 성장지원(혁신 제품 · 서비스)',
    category: 'etc',
    operator: '소상공인시장진흥공단',
    month: '2027-02',
    monthTo: '2027-03',
    monthWord: '접수',
    amount: '협력사 매칭 · 단계별 오디션 · 사업화 지원(300곳 안팎)',
    target: '식음료 · 뷰티 · 화장품 · 생활 소비재 소상공인',
    rules: { sizes: ['micro'] },
    who: (w) => /식품|음료|카페|커피|베이커리|제과|화장품|뷰티|생활용품|소비재|패션|의류/.test(w.said),
    blocks: [],
    find: /유망\s*로컬기업.*혁신\s*제품|혁신\s*제품\s*[·ㆍ‧]?\s*서비스\s*트랙/,
    post: '1073760',
    doc: R702,
  },
  {
    key: 'micro-local-anchor',
    title: '유망 로컬기업 성장지원(로컬앵커)',
    category: 'etc',
    operator: '소상공인시장진흥공단',
    month: '2027-02',
    monthTo: '2027-03',
    monthWord: '접수',
    amount: '시제품 · 브랜딩 · 마케팅 사업화자금(600곳 안팎)',
    target: '지역의 자원 · 문화를 살려 사업하는 소상공인',
    rules: { sizes: ['micro'] },
    who: (w) => /로컬|지역\s*(?:특산|자원|문화|브랜드)|특산물|농특산/.test(w.said),
    ask: () => ['지역 자원 · 문화를 살린 사업인지'],
    blocks: [],
    find: /로컬앵커|로컬기업\s*육성/,
    post: '1073760',
    doc: R702,
  },
  {
    key: 'micro-hundred-make',
    title: '백년소공인 육성',
    category: 'marketing',
    operator: '소상공인시장진흥공단',
    month: '2027-02',
    monthTo: '2027-03',
    monthWord: '접수',
    amount: '확인서 · 현판 + 온라인 판로 · 홍보 · 다른 지원사업 우대',
    target: '업력 15년 이상 제조 소공인',
    rules: { industries: ['제조'], minYears: 15, maxEmployees: 9, sizes: ['micro'] },
    who: makes,
    blocks: [],
    find: /백년\s*(?:소상공인|소공인|가게)/,
    post: '1073760',
    doc: R702,
  },
  {
    key: 'micro-hundred-shop',
    title: '백년가게 육성',
    category: 'marketing',
    operator: '소상공인시장진흥공단',
    month: '2027-02',
    monthTo: '2027-03',
    monthWord: '접수',
    amount: '확인서 · 현판 + 온라인 판로 · 홍보 · 다른 지원사업 우대',
    target: '업력 30년 이상 소상인(제조업 제외)',
    rules: { excludeIndustries: ['제조'], minYears: 30, sizes: ['micro'] },
    who: (w) => !makes(w),
    blocks: [],
    find: /백년\s*(?:소상공인|소공인|가게)/,
    post: '1073760',
    doc: R702,
  },
  {
    key: 'micro-smart-shop',
    title: '소상공인 스마트 기술보급',
    category: 'etc',
    operator: '소상공인시장진흥공단',
    month: '2027-03',
    monthWord: '접수',
    amount: '디지털 기기 값의 70% · 경영 소프트웨어 구독료의 80%',
    target: '스마트 기술을 들이려는 소상공인',
    rules: { sizes: ['micro'] },
    who: (w) => has(w, '도소매', '음식·숙박', '관광') || /미용|헬스|학원|매장|점포/.test(w.said),
    ask: () => ['키오스크 · 서빙로봇 같은 기기를 들일 생각이 있는지'],
    blocks: [],
    find: /스마트\s*(?:상점\s*)?기술\s*보급/,
    post: '1073760',
    doc: R702,
  },
  {
    key: 'micro-online',
    title: '소상공인 온라인판로 지원',
    category: 'marketing',
    operator: '한국중소벤처기업유통원(판판대로)',
    month: '2027-03',
    monthWord: '접수',
    amount: '온라인 입점 · 상세페이지 · 영상 제작 지원(1만 7천 곳 안팎)',
    target: '소상공인',
    rules: { sizes: ['micro'] },
    who: (w) => has(w, '제조', '도소매', '음식·숙박', '농림·수산'),
    ask: () => ['온라인으로 팔 제품이 있는지'],
    blocks: [],
    find: /온라인\s*판로\s*지원/,
    post: '1073760',
    doc: R702,
  },
  {
    key: 'micro-ai',
    title: '혁신 소상공인 AI 활용지원',
    category: 'etc',
    operator: '소상공인시장진흥공단',
    month: '2027-03',
    monthWord: '접수',
    amount: '멘토링 · 사업화자금(2,000곳 안팎)',
    target: '소상공인',
    rules: { sizes: ['micro'] },
    who: anyone,
    ask: () => ['AI 로 새로 해 보고 싶은 일이 있는지'],
    blocks: [],
    find: /소상공인\s*AI\s*활용/,
    post: '1073760',
    doc: R702,
  },
  {
    key: 'micro-accident-insurance',
    title: '소상공인 산재보험료 지원사업',
    category: 'hr',
    operator: '소상공인시장진흥공단',
    month: '2027-03',
    monthWord: '접수',
    amount: '낸 산재보험료의 50 ~ 80%를 최대 5년(올해 새로 생김 — 비율 · 한도는 사업 공고에서 정해요)',
    target: '중소기업 사업주 산재보험에 가입한 소상공인',
    rules: { sizes: ['micro'] },
    who: (w) => has(w, '제조', '건설') || /운수|운송|배달|설비/.test(w.said),
    ask: () => ['대표님이 사업주 산재보험에 가입했는지'],
    prep: ['중소기업 사업주 산재보험 가입(근로복지공단)'],
    blocks: [],
    find: /산재보험료\s*지원/,
    post: '1073760',
    doc: R702,
  },
  {
    key: 'smart-factory-together',
    title: '대중소 상생형 스마트공장',
    category: 'etc',
    month: '2027-04',
    monthWord: '접수',
    amount: '최대 1억 2천만원(정부 30% · 대기업 30% 이상 · 도입기업 40% 안)',
    target: '대기업 등과 함께하는 중소 · 중견기업',
    rules: { industries: ['제조'], sizes: ['small', 'micro'] },
    who: (w) => makes(w) && atLeast(w, 10),
    ask: () => ['함께할 대기업 · 중견기업 · 공공기관이 있는지'],
    prep: ['상생기관(대기업 · 중견기업 · 공공기관)이 내는 참여기업 모집에 신청해요'],
    blocks: FACTORY_BLOCKS,
    find: /대[·ㆍ‧]?\s*중[·ㆍ‧]?\s*소\s*상생형/,
    post: '1072138',
    doc: '제2026-620호(2026.10.30 · 스마트제조혁신 통합공고)',
  },
]

const postUrl = (post: string): string => post.startsWith('PBLN_') ? `https://www.bizinfo.go.kr/sii/siia/selectSIIA200Detail.do?pblancId=${post}` : `https://www.mss.go.kr/site/smba/ex/bbs/View.do?cbIdx=310&bcIdx=${post}&parentSeq=${post}`

/** 계획한 달에 공고가 안 나오는 일이 잦다 — 한 달은 더 두고 '공고 확인' 으로 */
const nextMonth = (ym: string): string => (ym.slice(5) === '12' ? `${Number(ym.slice(0, 4)) + 1}-01` : `${ym.slice(0, 5)}${String(Number(ym.slice(5)) + 1).padStart(2, '0')}`)

/** 공고 모양으로 — 공고 판 · 문구 · 신청 준비가 그대로 쓴다 */
function asNotice(x: SeasonProgram): GrantNotice {
  return {
    id: `${SEASON_ID}${x.key}`,
    title: x.title,
    agency: x.agency ?? '중소벤처기업부',
    operator: x.operator ?? '',
    category: x.category,
    applyStart: x.from ?? '',
    applyEnd: x.to ?? '',
    ...(x.toTime ? { applyEndTime: x.toTime } : {}),
    deadlineKind: x.untilSpent ? 'first_come' : 'date',
    ...(x.untilSpent ? { untilSpent: true } : {}),
    ...(x.month ? { opensMonth: x.month, opensUntil: x.monthTo ?? x.month, opensWord: x.monthWord ?? '접수', opensLate: nextMonth(x.monthTo ?? x.month) } : {}),
    // 금액이 아직 안 나온 사업은 비운다 — 고객 글에 '금액은 공고에서' 라는 줄을 만들지 않는다
    amountText: x.amount === LATER_AMOUNT ? '' : x.amount,
    target: x.target,
    summary: '',
    url: postUrl(x.post),
    rules: { ...NO_RULES, ...x.rules },
    source: 'season',
    published: false,
    ...(x.docs?.length ? { documents: [...x.docs] } : {}),
    ...(x.prep?.length ? { prepare: [...x.prep] } : {}),
    ...(x.blocks.length ? { blocks: [...x.blocks] } : {}),
    sourceDoc: `${x.agency ?? '중소벤처기업부'} 공고 ${x.doc}`,
    createdAt: `${SEASON_ON}T00:00:00.000Z`,
    updatedAt: `${SEASON_ON}T00:00:00.000Z`,
  }
}

/** 접수(공고)가 이미 지났나 — 날짜를 모르는 사업은 지났다고 하지 않는다 */
export const seasonOver = (x: Pick<SeasonProgram, 'to' | 'month' | 'monthTo'>, today: string): boolean => (x.to ? today > x.to : !!x.month && today.slice(0, 7) > (x.monthTo || x.month))

/** D-1114 그 사업을 물었을 때 AI 에 같이 보내는 한 줄 — 표에 적힌 것만(금액이 아직이면 아직이라고) */
export function seasonLine(x: SeasonProgram): string {
  const md = (d: string): string => `${Number(d.slice(0, 4))}년 ${Number(d.slice(5, 7))}월 ${Number(d.slice(8))}일`
  const when = x.to ? `접수 ${x.from ? md(x.from) : ''} ~ ${md(x.to)}${x.toTime ? ` ${x.toTime}` : ''}` : x.month ? `${Number(x.month.slice(0, 4))}년 ${Number(x.month.slice(5))}월${x.monthTo && x.monthTo !== x.month ? ` ~ ${Number(x.monthTo.slice(5))}월` : ''}에 ${x.monthWord ?? '접수'} 예정(날짜는 공고가 나와야 안다)` : '날짜는 공고에서'
  return [when, `대상 ${x.target}`, x.amount ? `지원 ${x.amount}` : '', x.blocks.length ? `신청할 수 없는 곳: ${x.blocks.join(' / ')}` : ''].filter(Boolean).join(' · ')
}

const BY_ID = new Map(SEASON_PROGRAMS.map((x) => [`${SEASON_ID}${x.key}`, x]))

/** 그 사업을 내는 곳이 낸 공고만 — 이름이 비슷한 지자체 공고에 잇지 않는다 */
const OURS = /중소벤처기업부|창업진흥원|중소벤처기업진흥공단|소상공인시장진흥공단|중소기업기술정보진흥원|스마트제조혁신추진단|한국중소벤처기업유통원/
/** 고객이 신청하는 공고가 아니라 사업을 맡을 기관 · 사람을 뽑는 공고 — 이름이 같아도 잇지 않는다('스마트서비스 지원 사업 주관기관 모집') */
const NOT_COMPANY = /(?:주관|운영|수행|전담|협력)\s*(?:기관|사)(?!업)|운영사|평가\s*위원|멘토\s*모집|서포터즈/

/** 둘 다 몇 차인지 적혀 있으면 같은 차수만 — 2차 모집 공고의 날짜가 1차에 붙지 않게 */
const roundOf = (title: string): string => /(\d)\s*차/.exec(title)?.[1] ?? ''
const sameRound = (a: string, b: string): boolean => !roundOf(a) || !roundOf(b) || roundOf(a) === roundOf(b)

/** 진짜 공고가 이 사업인가 — 이름이 같고 그 기관이 낸 올해 것(올린 날 · 제목의 해) */
const isReal = (x: SeasonProgram, n: GrantNotice): boolean =>
  n.source !== 'example' && x.find.test(n.title) && sameRound(x.title, n.title) && !NOT_COMPANY.test(n.title) && (x.by ?? OURS).test(`${n.agency} ${n.operator}`) && ((n.postedAt ?? '') >= '2026-12-01' || /2027/.test(n.title) || n.applyEnd >= '2027-01-01')

const cache = new WeakMap<readonly GrantNotice[], { today: string; list: GrantNotice[] }>()

/**
 * 미리 준비할 사업 — 표의 사업 + 받아 온 공고 가운데 접수 전인 것.
 * 표의 사업에 진짜 공고가 올라왔으면 그 공고의 이름 · 날짜 · 주소로(realId) — 공고 글만으로는 '누구나' 로 읽히는 사업도 표의 조건으로 맞는 업체를 짚는다. 모두 마감됐으면 뺀다.
 */
export function seasonNotices(real: readonly GrantNotice[], today: string): GrantNotice[] {
  const had = cache.get(real)
  if (had?.today === today) return had.list
  const out: GrantNotice[] = []
  const used = new Set<string>()
  for (const x of today >= SEASON_ON ? SEASON_PROGRAMS : []) {
    const base = asNotice(x)
    const hits = real.filter((n) => isReal(x, n))
    for (const h of hits) used.add(h.id)
    const now = hits.find((n) => deadlineOf(n, today).open) ?? hits.find((n) => deadlineOf(n, today).state === 'upcoming')
    if (hits.length && !now) continue
    // 표에 날짜가 있는 사업은 표의 이름으로, 날짜는 진짜 공고의 것으로(당겨지거나 늘어난 마감) — 한 공고에 갈래가 둘이라 마감이 서로 다른 것만 표의 날짜 그대로
    const n: GrantNotice = !now
      ? base
      : x.from
        ? { ...base, realId: now.id, url: now.url || base.url, ...(!isTwoTrack(x.title) && now.applyEnd ? { applyStart: now.applyStart || base.applyStart, applyEnd: now.applyEnd, applyEndTime: now.applyEndTime ?? (now.applyEnd === base.applyEnd ? base.applyEndTime : undefined), deadlineKind: now.deadlineKind } : {}) }
        : { ...base, realId: now.id, title: now.title, applyStart: now.applyStart, applyEnd: now.applyEnd, ...(now.applyEndTime ? { applyEndTime: now.applyEndTime } : {}), deadlineKind: now.deadlineKind, opensMonth: undefined, opensUntil: undefined, opensLate: undefined, url: now.url || base.url, sourceDoc: '' }
    if (deadlineOf(n, today).state !== 'closed') out.push(n)
  }
  for (const n of real) if (!used.has(n.id) && n.source !== 'example' && !NOT_COMPANY.test(n.title) && deadlineOf(n, today).state === 'upcoming') out.push(n)
  out.sort((a, b) => actBy(a, today).localeCompare(actBy(b, today)) || a.title.localeCompare(b.title, 'ko'))
  cache.set(real, { today, list: out })
  return out
}

/** 접수가 열리는 날(달만 알면 그 달 1일) · 이미 열렸으면 오늘 */
export function opensDay(n: Pick<GrantNotice, 'applyStart' | 'opensMonth'>, today: string): string {
  const on = n.applyStart || (n.opensMonth ? `${n.opensMonth}-01` : '')
  return on > today ? on : today
}

/** 먼저 움직여야 하는 차례 — 접수 중이면 마감일 · 접수 전이면 여는 날 · 달만 알면 그 달 말 · 예산이 떨어질 때까지는 맨 뒤 */
function actBy(n: GrantNotice, today: string): string {
  if (n.untilSpent) return '9999'
  if (n.applyStart > today) return n.applyStart
  return n.applyEnd || (n.opensMonth ? `${n.opensMonth}-28` : '9998')
}

/** 이 업체 기록에 적힌 글 — 업종 · 업무 · 메모(사업을 꺼낼 만한지 가르는 데만 쓴다 · 어디에도 싣지 않는다) */
function saidOf(r: ClientOpsRecord): string {
  return [r.industry, r.businessCategory, r.businessItem, ...(r.sales?.interests ?? []), ...r.notes_list.map((n) => n.text), r.notes].filter((v) => typeof v === 'string' && v).join(' · ')
}

/** 이 업체에 미리 말할 만한 사업 — 조건 맞음 · 확인 필요만, 열리는 때 차례 */
export function seasonFor(record: ClientOpsRecord, notices: readonly GrantNotice[], today: string): GrantMatch[] {
  const profiles = new Map<string, CompanyProfile>()
  const at = (day: string): CompanyProfile => {
    const had = profiles.get(day)
    if (had) return had
    const p = profileOfRecord(record, day)
    profiles.set(day, p)
    return p
  }
  return seasonMatch(at, saidOf(record), notices, today)
}

/** D-1095 업체 기록 없이 고른 조건만으로 — 가망고객 찾기 화면(지역 · 업종 · 업력을 모두 고른 뒤에만) */
export const seasonForProfile = (p: CompanyProfile, notices: readonly GrantNotice[], today: string): GrantMatch[] => (p.industry && p.years ? seasonMatch(() => p, p.industry, notices, today) : [])

function seasonMatch(at: (day: string) => CompanyProfile, said: string, notices: readonly GrantNotice[], today: string): GrantMatch[] {
  const now = at(today)
  // 업종도 설립일도 모르는 업체 — 다 '확인 필요' 로 늘어놓지 않는다
  if (!now.industry.trim() && !now.years) return []
  const out: GrantMatch[] = []
  for (const n of notices) {
    const p = at(opensDay(n, today))
    const m = matchGrant(n, p, today)
    if (m.verdict === 'no') continue
    const x = BY_ID.get(n.id)
    if (!x) {
      // 표에 없는 접수 전 공고 — 공고 목록과 같은 판정 그대로
      if (m.verdict !== 'general') out.push(m)
      continue
    }
    const w: Who = { p, cls: industryClasses(p.industry), said }
    if (!x.who(w)) continue
    const asks = x.ask?.(w) ?? []
    const reasons = [...m.reasons, ...asks.map((text, i) => ({ key: `ask${i}`, label: '확인', state: 'unknown' as const, text }))]
    const unknownCount = m.unknownCount + asks.length
    out.push({ ...m, reasons, unknownCount, verdict: unknownCount > 0 ? 'check' : 'fit' })
  }
  return out.sort((a, b) => actBy(a.notice, today).localeCompare(actBy(b.notice, today)) || verdictRank(a.verdict) - verdictRank(b.verdict) || a.unknownCount - b.unknownCount)
}

/** 이 날 안에 움직여야 하는 사업만 '오늘' 에 띄우고 업체 화면에서도 앞에 둔다 */
export const SEASON_TODAY_DAYS = 14

/** 마감(접수 전이면 여는 날)이 2주 안 — 날짜가 정해진 사업만 */
function isNear(n: GrantNotice, today: string): boolean {
  if (n.untilSpent || (!n.applyStart && !n.applyEnd)) return false
  const d = daysBetween(today, actBy(n, today))
  return d !== null && d >= 0 && d <= SEASON_TODAY_DAYS
}

/** 업체 하나에 미리 말할 사업 — 작년에 도전했던 사업 · 2주 안에 움직일 것(확인할 것 하나까지) · 확인할 것이 적은 것 차례 */
export function seasonRows(record: ClientOpsRecord, notices: readonly GrantNotice[], today: string): { match: GrantMatch; again: boolean }[] {
  const rank = (m: GrantMatch) => (m.unknownCount <= 1 && isNear(m.notice, today) ? -1 : Math.min(m.unknownCount, 2))
  return seasonFor(record, notices, today)
    .map((match) => ({ match, again: rejectedTwinOf(record, match.notice) !== null }))
    .sort((a, b) => Number(b.again) - Number(a.again) || rank(a.match) - rank(b.match) || actBy(a.match.notice, today).localeCompare(actBy(b.match.notice, today)))
}

/** 바로 위 '맞는 지원사업' 에 이미 있는 공고는 빼고 — 같은 사업을 두 번 보이지 않게 */
export function seasonBeside(record: ClientOpsRecord, notices: readonly GrantNotice[], above: readonly GrantMatch[], today: string): { match: GrantMatch; again: boolean }[] {
  const ids = new Set(above.map((m) => m.notice.id))
  return seasonRows(record, seasonNotices(notices, today), today).filter(({ match: { notice: n } }) => !ids.has(n.id) && !(n.realId && ids.has(n.realId)))
}

/** 사업마다 미리 말할 업체 — 계약 고객 먼저 */
export function seasonReach(clients: readonly GrantClient[], notices: readonly GrantNotice[], today: string): Map<string, { client: GrantClient; match: GrantMatch }[]> {
  const out = new Map<string, { client: GrantClient; match: GrantMatch }[]>(notices.map((n) => [n.id, []]))
  for (const client of clients) for (const match of seasonFor(client.record, notices, today)) out.get(match.notice.id)?.push({ client, match })
  for (const list of out.values())
    list.sort((a, b) => (a.client.kind === b.client.kind ? 0 : a.client.kind === 'contract' ? -1 : 1) || verdictRank(a.match.verdict) - verdictRank(b.match.verdict) || a.match.unknownCount - b.match.unknownCount || a.client.record.companyName.localeCompare(b.client.record.companyName, 'ko'))
  return out
}

/**
 * 오늘 화면 — 마감 · 여는 날이 2주 안인 사업을 아직 말씀드리지 않은 계약 고객.
 * 날짜가 확정된 사업만 · 확인할 것이 하나 이하인 것만 · 이미 신청 건이 있거나 알린 사업은 뺀다.
 */
export function seasonDue(clients: readonly GrantClient[], notices: readonly GrantNotice[], sent: readonly { clientId: string; noticeIds: readonly string[] }[], today: string): string[] {
  const near = notices.filter((n) => isNear(n, today))
  if (!near.length) return []
  const told = new Set(sent.flatMap((x) => x.noticeIds.map((id) => `${x.clientId}|${id}`)))
  return clients
    .filter((c) => c.kind === 'contract')
    .filter((c) => seasonFor(c.record, near, today).some((m) => m.unknownCount <= 1 && !applicationFor(c.record, m.notice) && !told.has(`${c.record.id}|${m.notice.id}`) && !(m.notice.realId && told.has(`${c.record.id}|${m.notice.realId}`))))
    .map((c) => c.record.id)
}

const mdWord = (d: string): string => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`
/** 때를 소리 내 읽을 말로 */
function whenSay(n: GrantNotice, today: string): string {
  if (n.untilSpent) return '예산이 떨어질 때까지 받아요'
  if (n.applyStart > today) return `${mdWord(n.applyStart)}에 접수가 시작돼요`
  if (n.applyEnd) return `${mdWord(n.applyEnd)}에 마감돼요`
  if (today.slice(0, 7) > (n.opensUntil || n.opensMonth || '')) return '곧 공고가 나올 예정이에요'
  const label = deadlineOf(n, today).label
  const two = /^(\d+) ~ (\d+)월/.exec(label)
  const word = two ? (Number(two[2]) - Number(two[1]) > 1 ? `${two[1]}월에서 ${two[2]}월 사이` : `${two[1]}월이나 ${two[2]}월`) : label.replace(/\s*(?:공고|접수)\s*예정$/, '')
  return `${word}에 ${n.opensWord === '공고' ? '공고가 나올' : '접수가 열릴'} 예정이에요`
}

/** D-1095 만나서 그대로 읽을 말 — 많아야 둘. 조건이 맞는다고 받는다고 하지 않는다 */
export function seasonSay(record: ClientOpsRecord, notices: readonly GrantNotice[], today: string): string[] {
  return seasonRows(record, notices, today)
    .filter(({ match }) => match.unknownCount <= 1 && !match.notice.untilSpent && !applicationFor(record, match.notice))
    .slice(0, 2)
    .map(({ match: m, again }) => {
      const n = m.notice
      const head = `${josa(`'${n.title.replace(/\s*\([^)]*\)\s*$/, '')}'`, '이/가')} ${whenSay(n, today)}.`
      if (again) return `${head} 지난해에 도전하셨던 사업이라, 이번에는 일찍 준비해 보시면 좋겠어요.`
      const ask = m.reasons.find((r) => r.state === 'unknown')
      if (!ask) return `${head} 회사 조건은 맞아 보이는데, 관심 있으시면 ${josa(n.prepare?.[0]?.replace(/\s*\(.*$/, '') ?? '서류', '을/를')} 먼저 준비해 두시면 좋아요.`
      if (ask.key === 'profile') return `${head} ${profileLacks(ask.text)}만 알려 주시면 준비를 시작할 수 있어요.`
      return ask.key.startsWith('ask') ? `${head} ${ask.text.replace(/\s*—.*$/, '')}만 알려 주시면 준비를 시작할 수 있어요.` : `${head} ${ask.label}만 알려 주시면 준비를 시작할 수 있어요.`
    })
}
