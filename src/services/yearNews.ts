/**
 * D-1079 올해 달라진 것 — 공식 문서로 확인한 사실만 한 표에.
 *
 * 1월이면 고객이 묻고(최저임금 · 4대보험 · 프리랜서 3.3%), 컨설턴트는 검색해 옮겨 적고, AI 는 지난해 숫자로 답한다.
 * 여기 적힌 것만 세 곳이 같이 쓴다 — ① 고객마다 해당되는 것만 골라 보내는 안내(인사 창과 같은 길) ② 글 주제의 사실 칸 ③ '올해 최저임금 얼마야' 같은 물음.
 *
 *  - 적는 것: 법령 · 고시 · 공고 원문으로 확인한 것만. 보도자료의 계획(1월 뒤 시행 예정)은 넣지 않는다.
 *  - 고객 글에는 판정 · 예상 금액 · 상품을 쓰지 않는다. 그 회사에 해당되는지 모르면 '…이 있으시면' 으로 쓴다.
 *  - 숫자는 계산하는 곳의 표(급여 요율 · 최저임금 · 육아 지원금 · 정책자금 공고)와 같아야 한다 — 시험(test:yearnews)이 견준다.
 *  - 해가 바뀌면 그해 문서를 읽고 표를 새로 적는다(`newsInYear` 가 다음 해에는 저절로 닫힌다).
 * 규칙 글이다(AI 아님) · 순수 함수.
 */
import type { ClientOpsRecord } from '../types/clientOps'
import { DURU_MAX_EMPLOYEES } from './duruRule'

export const NEWS_YEAR = 2027
export const NEWS_CHECKED_ON = '2027-01-01'

export type NewsId = 'minwage' | 'insure' | 'duru' | 'freelance' | 'kosme' | 'semas' | 'childcare' | 'startup' | 'succession' | 'treasury' | 'aijob' | 'support'

export interface NewsFact {
  id: NewsId
  /** 화면 이름 — '최저임금' */
  name: string
  /** 글 주제 — 주제 칸에 그대로 */
  topic: string
  /** 답 머리에 쓰는 한 줄(숫자까지) */
  head: string
  /** 사실 — 화면 · 글 쓰는 자료(문장마다 하나) */
  lines: readonly string[]
  source: string
  /** 이날까지 알릴 만하다('' 면 그해 내내) */
  until?: string
  /** 날짜가 든 줄은 그날이 지나면 뺀다 — 지난 접수일을 '첫 신청' 이라고 글에 쓰지 않게 */
  later?: { after: string; head: string; drop: number }
  /** 줄마다 이날까지 — 마감이 지난 줄은 글에 넣지 않는다 */
  lineUntil?: readonly string[]
}

export const NEWS: readonly NewsFact[] = [
  {
    id: 'minwage',
    name: '최저임금',
    topic: '2027년 최저임금 10,700원',
    head: '2027년 최저임금은 시급 10,700원이에요',
    lines: ['시급 10,700원(작년 10,320원에서 380원 · 3.7% 오름)', '주 40시간이면 월 2,236,300원(209시간)', '1월 1일부터 12월 31일까지 — 업종 구분 없음'],
    source: '고용노동부고시 제2026-60호',
  },
  {
    id: 'insure',
    name: '4대보험',
    topic: '2027년 4대보험 요율',
    head: '국민연금 · 고용보험 · 장기요양이 1월부터 올랐어요',
    lines: ['국민연금 회사 · 직원 각 5.0%(작년 4.75%)', '고용보험 실업급여 회사 · 직원 각 1.0%(작년 0.9%)', '장기요양은 건강보험료의 13.90%(작년 13.14%)', '건강보험은 회사 · 직원 각 3.595% 그대로'],
    source: '국민연금법 부칙(법률 제20903호) · 고용산재보험료징수법 시행령(제37053호) · 노인장기요양보험법 시행령(제37003호) · 국민건강보험법 시행령(제37051호)',
  },
  {
    id: 'duru',
    name: '두루누리',
    topic: '두루누리 지원이 80%에서 60%로',
    head: '두루누리 국민연금 지원이 1월부터 80%에서 60%로 줄었어요',
    lines: [
      '직원 10명 미만 회사가 새로 가입하는 직원의 국민연금을 지원받는 제도 — 1월분부터 60%(작년 80%)',
      '월 소득 270만 원 미만 · 신청 직전 1년 동안 직장 가입 이력이 없는 직원 · 한 사람 최대 36개월',
      '이번 달 보험료를 기한 안에 내야 다음 달 보험료에서 빠진다',
      '고용보험 쪽 비율은 근로복지공단 안내로 확인',
    ],
    source: '국민연금공단 공지(2026.12.22)',
  },
  {
    id: 'freelance',
    name: '프리랜서 원천징수',
    topic: '프리랜서 3.3%가 2.2%로',
    head: '프리랜서에게 주는 돈에서 떼는 세금이 3.3%에서 2.2%로 내렸어요',
    lines: ['1월 1일부터 지급하는 돈은 2.2%(소득세 2% + 지방소득세 0.2%)만 뗀다', '작년에 일한 것이라도 올해 지급하면 2.2%', '의료보건 용역 · 보험모집인 · 방문판매 · 음료배달은 3.3% 그대로'],
    source: '소득세법 제129조(법률 제22151호)',
  },
  {
    id: 'kosme',
    name: '중소기업 정책자금',
    topic: '2027년 중소기업 정책자금 접수',
    head: '중진공 정책자금은 1월 4일부터 신청을 받아요',
    lines: ['첫 신청 — 서울 · 지방 1월 4일 ~ 5일, 경기 · 인천 1월 6일 ~ 7일', '그 뒤로는 매월 초에 받고, 예산이 다 쓰이면 끝난다', '신청하는 곳은 중진공 누리집(www.kosmes.or.kr)'],
    source: '중소벤처기업부 공고 제2026-686호',
    until: '2027-03-31',
    later: { after: '2027-01-07', head: '중진공 정책자금은 매월 초에 신청을 받아요', drop: 0 },
  },
  {
    id: 'semas',
    name: '소상공인 정책자금',
    topic: '2027년 소상공인 정책자금 접수일',
    head: '소상공인 정책자금은 자금마다 여는 날이 달라요',
    lines: ['1월 4일 — 대환대출 · 일시적경영애로자금(매출이 줄어든 곳) · 재해자금', '1월 11일 — 신용취약소상공인자금 · 재도전특별자금 · 일시적경영애로자금(고용위기지역 같은 지역 사유)', '1월 26일 — 성장촉진자금', '소상공인이차보전은 3월에 따로 공고'],
    source: '중소벤처기업부 공고 제2026-705호',
    until: '2027-03-31',
  },
  {
    id: 'childcare',
    name: '육아휴직 지원금',
    topic: '2027년 육아휴직 지원금 바뀐 점',
    head: '올해 시작하는 육아휴직부터 회사가 받는 지원금이 달라졌어요',
    lines: ['중소기업(우선지원대상기업)이 받는 기본 지원금은 직원 한 명에 월 30만 원 그대로', '남성 직원 육아휴직은 사업장의 세 번째까지 월 20만 원을 더(작년 10만 원 · 작년에 시작했어도 올해 쓰는 기간은 20만 원)', '첫 석 달 월 100만 원 특례는 올해 시작하는 휴직부터 없음(작년에 시작한 휴직은 그대로)'],
    source: '고용노동부고시 제2026-126호',
  },
  {
    id: 'startup',
    name: '창업 세액감면',
    topic: '2027년 창업 세액감면 지역 기준',
    head: '올해 창업하는 회사부터 창업 세액감면의 지역 기준이 네 권역으로 바뀌어요',
    lines: ['수도권과밀억제권역 밖을 네 권역으로 나눠 25% · 50% · 60% · 70%(청년 창업은 75% · 100%)', '작년까지 창업한 회사는 예전 기준 그대로(올해 새로 벤처 확인을 받으면 올해 기준)', '장부 없이 추계로 신고하면 올해 과세연도부터 이 감면을 받지 못한다', '어느 시 · 군이 몇 권역인지는 시행령이 나와야 확정된다'],
    source: '조세특례제한법 제6조(법률 제22152호)',
  },
  {
    id: 'succession',
    name: '가업승계 특례',
    topic: '가업승계 증여특례, 6월 30일이 갈림길',
    head: '가업승계 증여특례 요건이 7월 1일부터 경영 10년에서 20년으로 올라가요',
    lines: ['6월 30일까지 증여하면 예전 기준(10년 이상 경영)', '7월 1일부터는 20년 이상 경영해야 하고 사후관리도 5년에서 10년으로', '7월 1일부터는 정부 심사위원회가 전문 기술 · 경영 노하우를 인정한 회사만', '20년 이상 50년 미만은 한도가 경영 연수 × 20억 원 · 50년 이상은 1,000억 원'],
    source: '조세특례제한법 제30조의6(법률 제22152호) · 상속세및증여세법 제18조의2(법률 제22150호)',
  },
  {
    id: 'treasury',
    name: '자기주식 세금',
    topic: '2027년 자기주식 세금 바뀐 점',
    head: '올해부터 비상장회사가 대표 주식을 사 주면 배당으로 봐요',
    lines: ['회사가 자기주식을 사면 사는 목적과 상관없이 판 사람의 이익을 배당으로 과세', '예전처럼 양도소득으로 보는 것은 회사가 아닌 다른 사람에게 팔 때', '작년까지 회사가 산 것은 예전 기준 그대로'],
    source: '소득세법 제17조(법률 제22151호)',
  },
  {
    id: 'aijob',
    name: '청년 AI 채용',
    topic: '청년 AI 첫 일자리, 기업 신청 1월 21일까지',
    head: 'AI 일을 맡길 청년을 뽑는 회사에 인건비를 주는 사업이 1월 21일까지 신청을 받아요',
    lines: [
      '기업 신청은 1월 6일 ~ 21일 18시 — HRD4U(hrd4u.or.kr/youthfirstjob)에서',
      '직원 10명 이상 1,000명 미만인 회사, AI 솔루션을 만들거나 파는 회사는 5명부터',
      'AI 훈련을 마친 청년 한 명에 월 최대 225만 원 + 멘토수당 10만 원(월급은 225만 원 이상)',
      '근무 시작은 5월 1일 또는 7월 1일 · 500곳 안팎을 심사로 고른다',
    ],
    source: '한국산업인력공단 2027년 청년 AI 첫 일자리 경력지원 공고(2026.12.29)',
    until: '2027-01-21',
    later: { after: '2027-01-21', head: '청년 AI 첫 일자리 사업의 기업 신청은 1월 21일에 끝났어요', drop: 0 },
  },
  {
    id: 'support',
    name: '정부지원사업 일정',
    topic: '2027년 상반기 정부지원사업 일정',
    head: '올해 정부 지원사업은 1월부터 차례로 접수해요',
    lines: [
      '1월 15일까지 — 수출성장패키지 1차(중소기업의 수출 준비 비용)',
      '1월 21일까지 — 로봇활용 · 공정자동화 구축(제조기업)',
      '1월 공고 예정 — 초기창업패키지(창업 3년 이내) · 창업도약패키지(창업 3년 넘고 7년 이내)',
      '4월 접수 예정 — 창업성장기술개발(창업 7년 이내 · 매출 20억 원 미만)',
    ],
    lineUntil: ['2027-01-15', '2027-01-21', '2027-01-31', '2027-04-30'],
    source: '중소벤처기업부 공고 제2026-700호 · 제2026-662호 · 제2026-693호 · 제2026-681호',
    until: '2027-03-31',
  },
]
export const newsOf = (id: NewsId): NewsFact => NEWS.find((n) => n.id === id) ?? NEWS[0]

/** 화면 한 줄에 쓰는 출처 — 문서가 여럿이면 앞의 하나만 '… 등' */
export const newsSource = (n: NewsFact): string => {
  const [first, ...rest] = n.source.split(' · ')
  return rest.length ? `${first} 등` : first
}

/** 이 표로 말해도 되는 날인가 — 확인한 날부터 그해 끝까지 */
export const newsInYear = (today: string): boolean => today >= NEWS_CHECKED_ON && today.slice(0, 4) === String(NEWS_YEAR)
/** 그날에 맞는 글 — 지난 날짜 줄은 빼고 */
export const newsAt = (n: NewsFact, today: string): NewsFact => (n.lineUntil ? { ...n, lines: n.lines.filter((_, i) => today <= (n.lineUntil?.[i] ?? '9')), lineUntil: undefined } : n.later && today > n.later.after ? { ...n, head: n.later.head, lines: n.lines.filter((_, i) => i !== n.later?.drop), later: undefined } : n)
const live = (n: NewsFact, today: string): boolean => newsInYear(today) && (!n.until || today <= n.until)
/** 지금 말할 것(접수일처럼 철이 지난 것은 뺀다) — 사업 일정은 '달라진 것' 이 아니라 뺀다(글 주제 · AI 물음에만) */
export const newsNow = (today: string): NewsFact[] => NEWS.filter((n) => n.id !== 'support' && live(n, today)).map((n) => newsAt(n, today))

/* ------------------------------------------------------------------ */
/* ① 고객마다 해당되는 것                                                  */
/* ------------------------------------------------------------------ */

/** 고객 글에 넣을 수 있는 것 — 보이는 차례. 세무 · 승계 이야기는 글이 아니라 만나서(민감한 말은 글에 쓰지 않는다) */
export const TELL_ORDER = ['minwage', 'insure', 'duru', 'freelance', 'kosme', 'semas', 'aijob', 'childcare'] as const
export type TellId = (typeof TELL_ORDER)[number]
/** 처음에는 꺼 둔 것 — 누구에게나 걸리는 이야기가 아니다 */
export const TELL_OFF: ReadonlySet<TellId> = new Set(['childcare', 'aijob', 'duru'])

const workOf = (r: ClientOpsRecord): string => [r.industry, r.businessCategory, r.businessItem].filter(Boolean).join(' ')
const headsOf = (r: ClientOpsRecord): number | null => {
  const m = /\d[\d,]*/.exec(String(r.employeeCount ?? ''))
  return m ? Number(m[0].replace(/,/g, '')) : null
}
/** 직원이 '없다' 고 적어 둔 곳 — 모르는 것과 다르다 */
const noStaff = (r: ClientOpsRecord): boolean => headsOf(r) === 0 || /^(?:없음|없다|무)$/.test(String(r.employeeCount ?? '').trim())
/** 소상공인 기준 가까이 — 제조 · 건설 · 운수 · 광업 10명 미만 · 그 밖 5명 미만(직원 수를 모르면 null) */
const smallShop = (r: ClientOpsRecord): boolean | null => {
  const n = headsOf(r)
  if (n === null) return null
  return n < (/제조|건설|운수|운송|물류|광업|공사/.test(workOf(r)) ? 10 : 5)
}
/** 정책자금 공고가 빼는 업종이 또렷한 곳 — 접수일을 알려 드릴 까닭이 없다 */
const NO_FUND = /병원|의원|한의원|치과|약국|변호사|법무|세무|회계|노무|변리|부동산|임대|금융|보험|대부|유흥|주점|단란|사행|골프장|안마/

/** AI 솔루션을 만들거나 파는 곳으로 보이는가 — 직원 5명부터 신청할 수 있다(공고 2. 신청 자격 ①) */
const AI_MAKER = /인공지능|(?<![a-z])AI(?![a-z])|소프트웨어|솔루션|플랫폼|응용\s*프로그램/i
const aiJobSize = (r: ClientOpsRecord): boolean => {
  const n = headsOf(r)
  return n !== null && n < 1000 && n >= (AI_MAKER.test(workOf(r)) ? 5 : 10)
}

/** 정책자금 판정(진단 화면 · 목록과 같은) — null 은 업종 · 설립일을 몰라 못 본 것 */
export type FundTell = Readonly<Record<'kosme' | 'semas', boolean | null>>

/** 이 업체에 해당되는 것 — 모르는 것은 '있으시면' 으로 쓸 수 있을 때만 남긴다. 고객에게 알릴 때는 `fundNews newsForClient` 로(정책자금을 판정대로) */
export function newsFor(r: ClientOpsRecord, today: string, judged?: FundTell): TellId[] {
  const staff = !noStaff(r)
  const small = smallShop(r)
  const fund = r.clientType !== 'consultant' && !NO_FUND.test(`${workOf(r)} ${r.companyName ?? ''}`)
  return TELL_ORDER.filter((id) => {
    if (!live(newsOf(id), today)) return false
    if (id === 'minwage' || id === 'insure' || id === 'childcare') return staff
    // 규모를 모르면 두 자금을 모두 늘어놓지 않는다
    // 만드는 회사는 소상공인이어도 중진공에 낼 수 있다(공고 ⑨ 예외)
    if ((id === 'kosme' || id === 'semas') && typeof judged?.[id] === 'boolean') return judged[id] === true
    if (id === 'kosme') return fund && (small === false || (small === true && /제조/.test(workOf(r))))
    if (id === 'semas') return fund && small === true
    if (id === 'aijob') return aiJobSize(r)
    // 직원 수를 아는 10명 미만만 — 모르는 곳에 '10명 미만이시면' 까지 늘어놓지 않는다
    if (id === 'duru') return staff && (headsOf(r) ?? DURU_MAX_EMPLOYEES) < DURU_MAX_EMPLOYEES
    return true
  })
}

/** 중진공 첫 신청 날 — 경기 · 인천만 다르다. 시 · 도가 안 적힌 주소('광주시 …')는 모르는 것으로 */
const METRO = /^\s*(?:경기|인천)/
const SIDO = /^\s*(?:서울|부산|대구|대전|광주광역|울산|세종|강원|충북|충남|충청|전북|전남|전라|경북|경남|경상|제주)/

/** 그 고객에게 쓰는 한 줄 */
export function tellLine(id: TellId, r: ClientOpsRecord, today: string): string {
  const known = (headsOf(r) ?? 0) > 0
  const jan = today < '2027-02-01'
  const pay = jan ? '1월 급여부터' : '올해 급여부터'
  switch (id) {
    case 'minwage':
      return `최저임금 — 시급 10,700원, 주 40시간이면 월 2,236,300원입니다.${known ? '' : ' 직원이 있으시면'} ${pay} 맞춰 주시면 됩니다.`
    case 'insure':
      return `4대보험 — 국민연금 5.0%, 고용보험 1.0%(회사 · 직원 각각), 장기요양은 건강보험료의 13.90%로 올랐습니다.${known ? '' : ' 직원이 있으시면'} ${pay} 떼는 금액이 달라집니다.`
    case 'duru':
      return '두루누리 — 직원 국민연금을 지원받고 계시면, 1월분부터 지원이 80%에서 60%로 줄어 내시는 보험료가 늘어납니다.'
    case 'freelance':
      return '프리랜서 비용 — 프리랜서에게 주시는 돈이 있으시면, 1월 1일 지급부터는 3.3%가 아니라 2.2%를 떼시면 됩니다(의료보건 · 보험 모집 · 방문판매 · 음료 배달은 3.3% 그대로입니다).'
    case 'kosme': {
      const at = r.businessAddress ?? ''
      const metro = METRO.test(at)
      const land = SIDO.test(at)
      if (today > (land ? '2027-01-05' : '2027-01-07')) return '중소기업 정책자금 — 올해 신청이 시작됐고, 매월 초에 중진공 누리집에서 받습니다.'
      const when = metro ? '1월 6일 ~ 7일' : land ? '1월 4일 ~ 5일' : '서울 · 지방 1월 4일 ~ 5일, 경기 · 인천 1월 6일 ~ 7일'
      return `중소기업 정책자금 — 올해 첫 신청은 ${when}이고, 그 뒤로는 매월 초에 중진공 누리집에서 받습니다.`
    }
    case 'semas':
      if (today > '2027-01-26') return '소상공인 정책자금 — 올해 신청이 시작됐습니다. 예산이 다 쓰이면 일찍 닫힐 수 있습니다.'
      return '소상공인 정책자금 — 대환대출 · 일시적경영애로자금은 1월 4일, 신용취약 · 재도전 자금은 1월 11일, 성장촉진자금은 1월 26일부터 신청을 받습니다.'
    case 'aijob':
      return `청년 AI 채용 — AI 일을 맡길 청년을 새로 뽑으실 계획이 있으시면, 인건비를 지원하는 사업이 ${today < '2027-01-06' ? '1월 6일부터 21일 오후 6시까지' : '1월 21일 오후 6시까지'} 기업 신청을 받습니다.`
    case 'childcare':
      return '육아휴직 — 올해 남성 직원이 쓰는 육아휴직은(작년에 시작했어도 올해 쓰는 기간은) 사업장의 세 번째까지 회사가 받는 지원금이 월 20만 원 더 나옵니다.'
  }
}

/**
 * 고객 글의 가운데 — 켠 것 가운데 이 분의 업체(둘일 수 있다)에 해당되는 것만. 하나도 없으면 ''.
 * 한 분이 두 회사라 같은 이야기가 다르게 나오면(서울 · 경기의 신청 날) 어느 회사 말인지 모른다 — 넓게 쓴 한 줄로(D-1094).
 */
export function tellBody(records: readonly ClientOpsRecord[], on: ReadonlySet<TellId>, today: string, idsOf: (r: ClientOpsRecord) => readonly TellId[] = (r) => newsFor(r, today)): string {
  const has = records.map((r) => ({ r, ids: idsOf(r) }))
  return TELL_ORDER.filter((id) => on.has(id))
    .flatMap((id) => {
      const of = has.filter((x) => x.ids.includes(id)).map((x) => x.r)
      if (!of.length) return []
      const said = new Set(of.map((r) => tellLine(id, r, today)))
      return [`· ${said.size === 1 ? [...said][0] : tellLine(id, { ...of[0], employeeCount: '', businessAddress: '' }, today)}`]
    })
    .join('\n')
}

/* ------------------------------------------------------------------ */
/* ② 글 주제                                                            */
/* ------------------------------------------------------------------ */

/** 글 주제로 내밀 때 — 1 ~ 3월(그 뒤로는 물으면 답만) */
export const newsTopicSeason = (today: string): boolean => newsInYear(today) && today < '2027-04-01'

/** 관심 분야 묶음마다 먼저 내밀 것 */
const FIELD_NEWS: Readonly<Record<string, readonly NewsId[]>> = {
  gov_money: ['kosme', 'support', 'semas', 'aijob', 'childcare'],
  tax: ['freelance', 'startup', 'treasury'],
  corp: ['succession', 'treasury', 'startup'],
  cert: ['kosme', 'startup'],
  hr: ['minwage', 'aijob', 'insure', 'duru', 'childcare'],
  finance: ['semas', 'kosme'],
}
/** 분야를 돌아가며 하나씩 → 누구나 찾는 것(최저임금 · 4대보험 · 프리랜서) → 나머지 */
/** only: 그 분야 것만(1주일치처럼 저절로 쓰기 시작하는 곳 — 노무 일을 하는 분께 가업승계 글을 쓰지 않게) */
export function newsTopics(today: string, fields: readonly string[] = [], only = false): NewsFact[] {
  if (!newsTopicSeason(today)) return []
  const lists = fields.map((f) => FIELD_NEWS[f] ?? [])
  const ids: NewsId[] = []
  const push = (id: NewsId) => {
    if (!ids.includes(id)) ids.push(id)
  }
  for (let i = 0; i < Math.max(0, ...lists.map((l) => l.length)); i += 1) for (const l of lists) if (l[i]) push(l[i])
  if (!only) for (const n of NEWS) push(n.id)
  return ids.map(newsOf).filter((n) => live(n, today)).map((n) => newsAt(n, today))
}
/** 주제 칸의 글이 이 표의 주제인가 — 손으로 조금 고쳐 적은 것('최저임금 2027')은 낱말로 */
export function newsOfTopic(topic: string, today: string): NewsFact | null {
  const t = topic.trim()
  if (!t || !newsInYear(today)) return null
  const same = NEWS.find((n) => n.topic === t)
  if (same) return newsAt(same, today)
  // 올해 이야기라고 적었을 때만 — '가업승계 증여특례 요건' 같은 늘 있는 주제에 올해 사실을 저절로 싣지 않는다
  if (!/2027|올해|새해|바뀌|바뀐|달라/.test(t)) return null
  return newsAsked(t, today)[0] ?? null
}
/** 글 쓰는 자료의 사실 칸에 — 여기 있는 숫자만 쓰게 */
export const newsFactText = (n: NewsFact): string => [`${n.head.replace(/요$/, '')} (확인한 사실 — ${n.source})`, ...n.lines].join('\n')

/** 글 주제로는 넓게 부르는 말 — '정책자금'(중진공 · 소상공인 둘 다) · '고용지원금' */
const WIDE: readonly (readonly [RegExp, readonly NewsId[]])[] = [
  [/정책\s*자금/, ['kosme', 'semas']],
  [/고용\s*(?:지원금|장려금)/, ['aijob', 'childcare']],
]
/** D-1092 여러 글을 한꺼번에 쓰는 자료(1주일치 · 콘텐츠 묶음)의 사실 칸에 — 주제에 그 낱말이 있으면 올해 숫자를(AI 는 올해 고시를 모른다). 없으면 '' */
export function newsForWriting(topic: string, today: string): string {
  if (!newsInYear(today)) return ''
  const hit = newsAsked(topic, today)
  const wide = WIDE.filter(([re]) => re.test(topic)).flatMap(([, ids]) => ids.map(newsOf).filter((n) => live(n, today)).map((n) => newsAt(n, today)))
  return [...hit, ...wide.filter((n) => !hit.some((h) => h.id === n.id))].slice(0, 2).map(newsFactText).join('\n')
}

/** AI 에 같이 보낼 한 줄 — 서버가 줄마다 300자에서 자르므로 숫자를 앞에 */
export function newsFactLines(n: NewsFact): string {
  const body = `${NEWS_YEAR}년 ${n.name} 기준(공식 문서로 확인 · 이 숫자로): ${n.lines.join(' / ')}`
  // 한 줄 300자 — 넘치면 숫자가 아니라 문서 이름을 줄인다
  const doc = ` [${newsSource(n).split(' · ')[0]}]`
  return body.length + doc.length < 300 ? body + doc : body.slice(0, 299)
}

/* ------------------------------------------------------------------ */
/* ③ 묻는 말                                                            */
/* ------------------------------------------------------------------ */

const WORDS: Readonly<Record<NewsId, RegExp>> = {
  aijob: /청년\s*(?:AI|에이아이|인공지능)|(?:AI|에이아이|인공지능)\s*(?:첫\s*)?일자리|청년\s*첫\s*일자리/i,
  minwage: /최저\s*(?:임금|시급|월급)/,
  duru: /두루누리/,
  insure: /건보료|4대\s*보험|사대\s*보험|국민\s*연금|고용\s*보험|장기\s*요양|건강\s*보험|실업\s*급여/,
  // '원천징수' 만으로는 누구에게 주는 돈인지 모른다 — 직원 월급 · 배당 · 이자 · 퇴직금 · 한 번뿐인 강의는 2.2% 가 아니다
  freelance: /프리랜서|(?:3\.3|2\.2)\s*(?:%|퍼센트|프로)|^(?!.*(?:직원|근로|월급|급여|상여|알바|아르바이트|일용|배당|이자|빌린|퇴직|기타\s*소득|일회성|한\s*번|상금|경품|임대|신고|납부|언제|기한|며칠|매달|매월|영수증)).*원천\s*(?:징수|세)/,
  kosme: /중진공|중소기업\s*정책\s*자금/,
  semas: /소상공인\s*(?:정책\s*)?자금|소진공/,
  childcare: /육아\s*휴직/,
  startup: /창업\s*(?:세액\s*)?감면|창감(?![가-힣])/,
  succession: /(?:가업\s*)?승계/,
  treasury: /자기\s*주식|자사주/,
  support: /정부\s*지원\s*사업|지원\s*사업\s*(?:일정|달력|언제)|창업\s*패키지|도약\s*패키지/,
}
/** 그 말에 든 것 — 적힌 차례 */
export function newsAsked(text: string, today: string): NewsFact[] {
  if (!newsInYear(today)) return []
  return NEWS.map((n) => ({ n, at: text.search(WORDS[n.id]) }))
    .filter((x) => x.at >= 0)
    .sort((a, b) => a.at - b.at)
    .map((x) => newsAt(x.n, today))
}
