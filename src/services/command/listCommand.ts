/**
 * D-784 말로 고객 목록 묻기 — "서류 덜 받은 업체 어디야" · "미수금 있는 곳 알려 줘" · "연구소 되는 업체 어디야" · "2차 미팅 단계 업체"
 * D-785 영업 현황 — "영업 현황 알려 줘" · "잠재고객 몇 곳이야"
 * D-786 기한 · 챙길 고객 — "놓치면 끝나는 기한 뭐 있어" · "재계약 챙길 업체 어디야" · "오래 연락 안 한 고객 누구야"
 *
 * 대표(최종 목표): "그릇 먼저(규칙) — AI 없이도 기본 결과가 나오게."
 * 여기는 말 읽기만(가볍게). 고르는 조건은 고객 관리 '보기'(clientOpsFilter) · 카드 추천 띠(cardRecoChips) · 영업 보드(groupBySalesStage)와
 * 같은 함수가 정한다(listRun.ts — 조건을 따로 만들지 않는다).
 *  - 업체 이름을 말하면 여기가 아니다(그 업체 한 줄 — clientCommand).
 *  - '어디부터 연락할까' 처럼 판단을 묻는 말은 받지 않는다(AI · 규칙 정리가 답한다).
 * 규칙 계산이다(AI 아님).
 */
import type { SalesStage } from '../../types/clientOps'
import { SALES_STAGE_LABEL } from '../../types/clientOps'
import { intentsOf, INTENT_MODULES } from '../homeAsk/homeAsk'
import { dropLeadFiller } from '../homeAsk/todoCommand'
import { STAGE_WORDS } from './clientEdit'

export type ListKey = 'docs' | 'unpaid' | 'overdue' | 'late' | 'waiting' | 'module' | 'stage' | 'count' | 'sales' | 'deadline' | 'care'

export interface ListAsk {
  key: ListKey
  /** key = module — 모듈 키(맞춤 추천 판정 key 와 같다) */
  modules?: string[]
  /** key = stage */
  stage?: SalesStage
  /** key = care — 재계약 · 1주년 · 오래 조용 가운데 하나만 물었을 때 */
  care?: 'renewal' | 'anniversary' | 'quiet'
  heard: string
}

/** 여러 업체를 가리키는 말 */
const MANY = /(업체|고객|회사|거래처|(?<![가-힣])곳|군데|(?:있는|된|되는|받은|지난|남은|인|한|준|낸)\s*데)/
/** 목록 · 수를 묻는 말 */
const WHICH = /(어디|어느|누구|몇\s*(?:곳|군데|개|명|건)|목록|리스트|명단|알려|보여|뽑아\s*줘|정리해|찾아|있어\??$|있나|있지|있는지|있을까|(?:업체|고객|회사|거래처|곳)(?:들)?\s*(?:은|는)?\s*\??$)/
/** 판단 · 쓰기 · 다른 길잡이의 말 */
const NOT = /(등록|추가해|넣어|적어|메모|기록해|미뤄|옮겨|바꿔|고쳐|삭제|지워|문구|문자|카톡|써\s*줘|글|콘텐츠|주제|왜|어떻게|방법|전략|우선\s*순위|부터|먼저|열어|화면)/

const CRITERIA: readonly [Exclude<ListKey, 'module' | 'stage' | 'count' | 'sales'>, RegExp, string][] = [
  ['docs', /서류.{0,12}(?:덜|안\s*(?:낸|준|보낸|받은|온|들어온|왔)|못\s*받은|기다리|밀린|남은|회신|안\s*옴)/, '서류 덜 받은 업체'],
  ['overdue', /(?:돈|잔금|수금|미수금?|입금|결제|수수료|계약금).{0,10}(?:지난|밀린|연체|늦은)|연체|(?:받을|입금)\s*날.{0,4}지난/, '받을 날이 지난 업체'],
  ['unpaid', /미수금?|받을\s*돈|못\s*받은\s*돈|안\s*받은\s*돈|안\s*들어온\s*돈|잔금\s*(?:남|안)|돈\s*(?:못|안)\s*받은|돈\s*(?:을\s*)?(?:아직\s*)?안\s*(?:준|낸|보낸|넣은)|입금\s*(?:을\s*)?(?:아직\s*)?(?:안|못)\s*(?:한|된|들어온)|결제\s*(?:아직\s*)?안\s*한/, '받을 돈이 있는 업체'],
  ['late', /(?:약속|다음\s*할\s*일|연락).{0,8}(?:지난|놓친|밀린|늦은)/, '다음 약속이 지난 업체'],
  ['waiting', /(?:회신|답장?|답변).{0,8}(?:기다|대기|안\s*온|없는)/, '고객 회신을 기다리는 업체'],
]
/** 모듈이 되는 곳을 묻는 말 */
const MODULE_FIT = /(되는|돼\??$|되나|될까|가능|받을\s*수|할\s*수|만들\s*수|맞는|해당|추천|제안할|할\s*만한|대상)/
const MODULE_LABEL: Record<string, string> = { 'policy-funding': '정책자금', employment: '고용지원금', labcare: '연구소', tax: '절세', 'startup-tax': '창업감면', grants: '지원사업' }
/** D-786 놓치면 끝나는 기한 · 다가오는 마감(업무 마감 · 신청 마감 · 도구 기한 · 서류 만료) */
const DEADLINE = /놓치면\s*끝나는|(?:마감|기한|만료).{0,14}(?:임박|다가오|다가온|가까운|얼마\s*안|곧|뭐|있어|있나|있지|알려|보여|정리|어디|어느)|(?:임박한|다가오는|급한|곧)\s*(?:마감|기한|만료)|(?:이번\s*주|다음\s*주|이번\s*달)\s*(?:마감|기한|만료)/
/** D-786 챙길 계약 고객 — 재계약 · 계약 1주년 · 한 달 넘게 조용 */
const CARE = /(챙길|챙겨야\s*할|안부|오래\s*(?:연락|조용)|연락\s*(?:안\s*한|못\s*한|뜸한|끊긴)|조용한|재계약|계약\s*(?:이\s*)?(?:끝나|만료|종료)|(?:1|일)\s*주년)/
const SALES = /(영업|파이프라인).{0,6}(현황|상황|요약|정리|어때|어떻게\s*돼|브리핑|단계)|파이프라인\s*(?:알려|보여)/
const COUNT = /(?:고객|업체|거래처|계약\s*고객|잠재\s*고객)\s*(?:이|가|은|는|수|수가)?\s*(?:모두|전부|총)?\s*몇\s*(?:곳|군데|개|명)/

export function listAsk(text: string): ListAsk | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length < 5 || t.length > 50 || NOT.test(t)) return null
  if (SALES.test(t)) return { key: 'sales', heard: '영업 현황' }
  const stage = STAGE_WORDS.find(([, re]) => re.test(t))
  // 영업 단계 — '2차 미팅 단계 업체 어디야' · '보류한 곳 알려 줘'(잠재고객 · 계약 고객 수는 아래 count 로)
  if (stage && stage[0] !== 'lead' && stage[0] !== 'contracted' && MANY.test(t) && WHICH.test(t)) return { key: 'stage', stage: stage[0], heard: `${SALES_STAGE_LABEL[stage[0]]} 단계 업체` }
  if (COUNT.test(t)) return { key: 'count', heard: '고객 수' }
  // D-786 기한 — '놓치면 끝나는 기한 뭐 있어' · '이번 주 마감 알려 줘'(할 일 · 일정을 묻는 말은 일정 묻기가 먼저 받는다)
  if (DEADLINE.test(t) && !/(재계약|계약\s*(?:기간|만료|종료)|할\s*일|할일|일정)/.test(t)) return { key: 'deadline', heard: '다가오는 마감 · 기한' }
  if (!MANY.test(t) || !WHICH.test(t)) return null
  const hit = CRITERIA.find(([, re]) => re.test(t))
  if (hit) return { key: hit[0], heard: hit[2] }
  // D-786 챙길 계약 고객 — 오늘 화면 '안부 챙길 계약 고객' 칸과 같은 목록
  if (CARE.test(t)) {
    const care = /재계약|계약\s*(?:이\s*)?(?:끝나|만료|종료)/.test(t) ? 'renewal' : /주년/.test(t) ? 'anniversary' : /(오래|조용|연락\s*(?:안|못|뜸|끊))/.test(t) ? 'quiet' : undefined
    return { key: 'care', ...(care ? { care } : {}), heard: care === 'renewal' ? '재계약을 챙길 업체' : care === 'anniversary' ? '계약 1주년이 가까운 업체' : care === 'quiet' ? '오래 조용한 계약 고객' : '챙길 계약 고객' }
  }
  const modules = [...new Set(intentsOf(t).flatMap((k) => INTENT_MODULES[k] ?? []))]
  // D-860 사정을 말하며 제도를 묻는 말('직원 10명인데 받을 수 있는 지원금 뭐 있어')은 업체 목록을 묻는 말이 아니다 — 업체 · 고객 · 어디 · 누구를 말했을 때만
  if (modules.length && MODULE_FIT.test(t) && (/(업체|고객|거래처|회사|곳|어디|누구|누가|몇\s*(?:곳|군데|개))/.test(t) || !/(인데|이면|라면|\d+\s*(?:명|억|만|년))/.test(t))) return { key: 'module', modules, heard: `${modules.map((m) => MODULE_LABEL[m] ?? m).join(' · ')} 되는 업체` }
  if (stage) return { key: 'stage', stage: stage[0], heard: `${SALES_STAGE_LABEL[stage[0]]} 업체` }
  return null
}
