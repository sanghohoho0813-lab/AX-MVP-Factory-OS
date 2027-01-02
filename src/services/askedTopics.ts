/**
 * D-1014 남긴 말 · 들은 사정 → 영업 주제(관심사 이름).
 *
 * 예전에는 신청하며 '직원 3명 더 뽑으려는데 지원금 상담 …' 이라고 적고, 통화에서 '청년 채용 계획' 을 들어 적어 두어도
 * 1차 미팅 준비는 '세무·자금 구조 전반' 질문을 내놓았다 — 관심사는 1차 미팅 뒤에야 정하기 때문이다(D-124).
 *  - 관심사 칸을 채우지 않는다(짐작을 기록으로 남기지 않는다) — 질문 · 전략을 고르는 데만 쓴다
 *  - 하지 않겠다는 말('대출은 말고')은 주제가 아니다
 * 규칙으로 읽는다(AI 아님).
 */
import type { ClientOpsRecord } from '../types/clientOps'
import { ASK_UNSURE, type AskPicks } from '../lib/askPicks'
import { scenarioAnswer, type QuestionKey } from './scenarioAnswers'

const WORDS: readonly [string, RegExp][] = [
  ['고용지원금', /고용\s*(?:지원금|장려금|촉진|창출|유지)|도약\s*장려금|(?<!근로\s?)장려금|채용\s*(?:지원금|장려금)|일자리\s*(?:지원금|자금|안정)|육아\s*휴직|청년\s*(?:고용|채용)|(?:직원|고용)[^.!?]{0,8}지원금|(?:직원|사람|인원|인력|청년)[^.!?]{0,14}(?:뽑(?!아\s*(?:서\s*)?(?:주|준|줄|줬|드|보내|왔))|채용|충원|못\s*구|구하)|(?:직원|인원|인력)(?:을|를|도|좀|\s|\d|한|두|세|몇|명|더)*\s*늘[리릴]|(?:뽑|채용)[^.!?]{0,16}지원/],
  ['정책자금', /정책\s*자금|(?:운전|운영|시설)\s*자금|자금\s*(?:조달|지원|상담|이\s*필요|필요|이\s*부족|부족|문제|사정|이\s*급|난)|자금만|대출|(?<!하자\s?|이행\s?)보증서|소진공|중진공|신용\s*보증|기술\s*보증/],
  ['가지급금', /가지급금/],
  ['가업승계', /(?<!고용\s?)승계|증여|상속|(?:자녀|아들|딸)[^.!?]{0,12}(?:물려|넘기|넘겨|지분)/],
  ['연구소', /연구소|연구\s*전담\s*부서/],
  ['벤처인증', /벤처|이노비즈|메인비즈/],
  ['임원퇴직금', /(?:임원|대표)[^.!?]{0,6}퇴직금/],
  ['미처분이익잉여금', /잉여금/],
  ['법인전환', /법인\s*전환|법인으로\s*(?:전환|바꾸|바꿀)/],
  ['정관정비', /정관(?!장)/],
]
/** 하지 않겠다는 말 — '불안하네요 · 미안하지만 · 제안하신' 의 '안하' 는 아니다 */
const NOT_WANTED = /말고|필요\s*(?:는\s*|도\s*)?없(?!는\s*[가-힣]|어서)|관심\s*(?:은\s*|이\s*|도\s*)?없|(?:계획|생각|예정|마음)(?:은|이|도)?\s*(?:아직\s*|전혀\s*)?없(?!어서)|(?<![가-힣])안\s*(?:할|하(?!면)|해(?!\s*(?:줘|주|줬|보|봤|본))|받(?!아\s*(?:봤|본|보))|뽑|늘|필요)|빼고(?!\s*싶)/
/** 이미 한 일 — '추가로 더 받을 수 있는지' 를 같이 물었으면 물어본 것이다 */
const HAD = /이미\s*(?:했|받았|받아|끝)/
const MORE = /추가|더\s*(?:받|할|있)|또\s*(?:받|할)|한\s*번\s*더/

const SAID: Partial<Record<QuestionKey, string>> = {
  hireYouth: '고용지원금',
  hireSenior: '고용지원금',
  hireWoman: '고용지원금',
  hireDisabled: '고용지원금',
  childcare: '고용지원금',
  contract: '고용지원금',
  retireKeep: '고용지원금',
  loan: '가지급금',
  retire: '임원퇴직금',
  succession: '가업승계',
  facility: '정책자금',
  interior: '정책자금',
  highRateLoan: '정책자금',
}

/** 마디로 — 문장 · 쉼표 · '…고 ' 에서 끊는다('빼고 싶어요 · 받고 싶어요' 는 한 마디) */
const partsOf = (text: string): string[] => text.split(/(?<=[.!?\n,])|(?<=(?:고|지만|는데)\s)(?!싶)/)
const refused = (part: string, all: string): boolean => NOT_WANTED.test(part) || (HAD.test(part) && !MORE.test(all))

/** 하지 않겠다는 마디를 뺀 글 — 미팅 주제를 고르는 곳이 '승계는 관심 없고' 에서 승계를 고르지 않게 */
export const wantedText = (text: string): string =>
  partsOf(text)
    .filter((p) => !refused(p, text))
    .join('')
    .trim()

/** 글에서 주제 이름 — 나온 차례대로 */
export function topicsIn(text: string): string[] {
  const out: { name: string; at: number }[] = []
  let base = 0
  for (const part of partsOf(text)) {
    if (!refused(part, text))
      for (const [name, re] of WORDS) {
        const m = re.exec(part)
        if (m && !out.some((x) => x.name === name)) out.push({ name, at: base + m.index })
      }
    base += part.length
  }
  return out.sort((a, b) => a.at - b.at).map((x) => x.name)
}

/** D-1116 상담 신청에서 눌러 준 것 → 영업 주제. 어느 제도인지 모르는 것(지원사업 · 인증 · 특허)은 누른 이름 그대로 — 벤처인증이라고 짐작하지 않는다 */
const PICKED: Record<string, string> = { '사업 자금 · 대출': '정책자금', '직원 채용 지원금': '고용지원금', 세금: '절세' }
/** 고객에게 보낼 글에 쓸 이름 — 눌러 주신 말 그대로(정책자금 · 고용지원금이라고 말씀하신 것이 아니다). 세금처럼 남이 보면 안 될 수 있는 것은 쓰지 않는다 */
export const pickedSay = (asked: AskPicks | undefined): string[] => (asked?.topics ?? []).filter((t) => t !== ASK_UNSURE && t !== '세금')
export const pickedTopics = (asked: AskPicks | undefined): string[] => (asked?.topics ?? []).filter((t) => t !== ASK_UNSURE).map((t) => PICKED[t] ?? t)

/** 이 업체가 물어본 것 — 남긴 말 · 대표 고민 · 신청할 때 눌러 준 것 + 들은 사정('있다' 고 답한 것만) */
export function askedTopics(record: Pick<ClientOpsRecord, 'sales' | 'decided'>): string[] {
  const said = (Object.entries(SAID) as [QuestionKey, string][]).filter(([k]) => scenarioAnswer(record, k) === 'yes').map(([, v]) => v)
  return [...new Set([...topicsIn(record.sales?.concern ?? ''), ...pickedTopics(record.sales?.asked), ...said])]
}

/** 주제 → 미팅 준비 '오늘 꺼낼 항목' 분야 */
const CATEGORY: Record<string, string> = {
  고용지원금: '고용·인력',
  정책자금: '자금조달',
  연구소: '연구소·인증',
  벤처인증: '연구소·인증',
  가지급금: '자본·세무',
  미처분이익잉여금: '자본·세무',
  임원퇴직금: '자본·세무',
  정관정비: '자본·세무',
  법인전환: '자본·세무',
  가업승계: '승계·리스크',
  절세: '자본·세무',
  '정부 지원사업': '자금조달',
  '인증 · 특허': '연구소·인증',
}
export const askedCategories = (topics: readonly string[]): string[] => [...new Set(topics.map((t) => CATEGORY[t]).filter(Boolean))]
