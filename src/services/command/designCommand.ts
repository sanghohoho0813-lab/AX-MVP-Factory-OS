/**
 * D-783 말로 설계서 — "○○ 청년 2명 뽑으면 얼마 받아?" · "○○ 연구소 만들면 공제 얼마야" · "○○ 법인전환하면 얼마 아껴?" · "○○ 직원 육아휴직 쓰면 얼마 받아?"(D-980)
 *
 * 대표(최종 목표): "말 한 마디 = 일 시키기 — 알아서 맞는 모듈을 돌려 결과를."
 * 업체 화면 '상황별 한 장 설계서'(D-242)와 같은 함수로 한 장을 낸다(designRun.ts — 무거운 모듈은 그때 불러온다).
 * 여기는 말 읽기만(가볍게): 업체 한 곳 + 상황(채용 · 연구소 · 법인전환) + 돈 · 설계를 묻는 말.
 *  - 판정만 묻는 말('○○ 연구소 만들 수 있어?')은 판정 한 장(clientCommand)이 받는다.
 *  - 누구를 뽑는지 말하지 않으면 청년으로 계산하고 그렇게 적는다.
 * 규칙 계산이다(AI 아님).
 */
import { findClients, type NamedClient } from '../homeAsk/homeAsk'
import { dropLeadFiller } from '../homeAsk/todoCommand'

export type DesignId = 'hire-youth' | 'hire-senior' | 'lab-start' | 'startup-hire' | 'corp-convert' | 'hire-woman' | 'hire-disabled' | 'childcare'

export interface DesignCommand {
  clientId: string
  plan: DesignId
  /** 말한 사람 수 — 없으면 null(그 상황의 기본 수) */
  count: number | null
  /** 누구를 뽑는지 말하지 않아 청년으로 본 경우 */
  guessed: boolean
  heard: string
}

const HIRE = /(채용|뽑|고용\s*하|고용\s*할|고용하|입사|충원|구인|들이면|들일)/
const WHO: readonly [DesignId, RegExp][] = [
  ['hire-disabled', /장애인/],
  ['hire-woman', /경력\s*단절|경단녀/],
  ['hire-senior', /(?:60|육십)\s*세|고령자?|시니어|장년|어르신|정년\s*(?:지난|넘은)/],
  ['hire-youth', /청년|신입|젊은\s*(?:직원|사람|친구)/],
]
const LAB = /(연구소|전담\s*부서|연구\s*전담)/
const LAB_DO = /(만들|설립|세우|차리|내면|두면|하면)/
const CONVERT = /법인\s*(?:으로\s*)?전환|법인으로\s*(?:바꾸|바꿔)/
/** 직원 출산 · 육아휴직 — '○○ 직원 육아휴직 쓰면 얼마 받아' · '○○ 출산휴가 들어가는 직원 설계서'(채용 말보다 먼저 — '대체인력 뽑으면' 도 이 상황) */
const CHILD = /(육아\s*휴직|출산\s*(?:전후\s*)?휴가|대체\s*인력|업무\s*분담)/
/** 회사가 받는 돈 · 설계를 묻는 말 — '출산휴가 받아'(알리는 말)는 아니다 */
const CHILD_WANT = /(얼마|설계|지원금|장려금|받을\s*수\s*있|혜택|합계|한\s*장)/
/** 직원이 받는 급여를 묻는 말('육아휴직 급여 얼마야')은 회사 장려금 설계서가 아니다 */
const WORKER_PAY = /급여/
const COMPANY_PAY = /(지원금|장려금|회사)/
/** 돈 · 설계를 묻는 말 */
const WANT = /(얼마|설계|받을\s*수\s*있는\s*(?:돈|금액|지원|혜택)|받아\??$|받나|받지|나와\??$|나오|혜택|이득|유리|아끼|아낄|줄어|줄일|절감|합계|한\s*장)/
/** 사람 수를 말하고 되는지 물을 때도 설계서(맞는지 · 금액이 한 장에 같이) */
const CAN = /(받을\s*수|되나|될까|돼\??$|가능)/
const NOT = /(일정에|할\s*일|할일|메모|기록해|적어|등록|문구|문자|카톡|공고|콘텐츠|스레드|릴스|글\s*써|어떻게\s*말|대본|미뤄|옮겨|끝났|완료)/

const LABEL: Record<DesignId, string> = {
  'hire-youth': '청년 채용',
  'hire-senior': '만 60세 이상 채용',
  'hire-woman': '경력단절 여성 채용',
  'hire-disabled': '장애인 채용',
  'startup-hire': '창업 5년 안 채용',
  'lab-start': '연구소 만들기',
  'corp-convert': '법인전환',
  childcare: '직원 출산 · 육아휴직',
}

export function designCommand(text: string, clients: readonly NamedClient[], aliases: Readonly<Record<string, string>> = {}): DesignCommand | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length < 6 || t.length > 70 || NOT.test(t)) return null
  const ids = findClients(t, clients, aliases)
  if (ids.length !== 1) return null
  const m = /(\d{1,2})\s*명/.exec(t)
  const count = m && Number(m[1]) > 0 ? Number(m[1]) : null
  const sheet = /설계서/.test(t)
  let plan: DesignId | null = null
  let guessed = false
  if (CONVERT.test(t)) {
    if (WANT.test(t) || sheet) plan = 'corp-convert'
  } else if (CHILD.test(t) && (!HIRE.test(t) || /대체\s*인력/.test(t))) {
    // 돈 · 설계를 물을 때만('○○ 육아휴직 서류 뭐 필요해' · '김대리 출산휴가 받아' 는 받지 않는다) ·
    // 채용 말이 같이 있으면 대체인력일 때만('육아휴직 끝난 경력단절 여성 뽑으면' 은 경력단절 채용) · 직원 급여를 묻는 말은 받지 않는다
    if ((CHILD_WANT.test(t) || sheet) && !(WORKER_PAY.test(t) && !COMPANY_PAY.test(t))) plan = 'childcare'
  } else if (HIRE.test(t) || (sheet && WHO.some(([, re]) => re.test(t)))) {
    // D-944 '○○ 청년 2명 뽑으면'(말끝 없이 — 사람 수를 말한 '…면' 으로 끝남)도 설계서
    if (!(WANT.test(t) || sheet || (count !== null && (CAN.test(t) || /면\s*\??$/.test(t))))) return null
    const who = WHO.find(([, re]) => re.test(t))
    plan = who ? who[0] : 'hire-youth'
    guessed = !who
    if (plan === 'hire-youth' && /창업/.test(t)) plan = 'startup-hire'
  } else if (LAB.test(t) && (LAB_DO.test(t) || sheet)) {
    // '연구소 만들 수 있어?' 는 판정 — 돈 · 설계를 물을 때만
    if (WANT.test(t) || sheet) plan = 'lab-start'
  }
  if (!plan) return null
  const name = clients.find((c) => c.id === ids[0])?.companyName ?? '업체'
  return { clientId: ids[0], plan, count, guessed, heard: `${name} ${LABEL[plan]}${count ? ` ${count}명` : ''} 설계서` }
}
