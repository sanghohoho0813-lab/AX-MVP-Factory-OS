/**
 * D-1114 AI 에 묻는 제도 질문 — 우리가 공식 문서로 확인해 둔 기준을 같이 보낸다.
 *
 * AI 는 올해 고시 · 공고 · 바뀐 조문을 모른다. 그런데 '고용촉진장려금 언제까지 신청해야 해? · 직원 10명 되면 뭐 해야 해? · 벤처 갱신은?' 이라고 물으면
 * 지난해 숫자를 자신 있게 말한다 — 컨설턴트가 그대로 고객에게 말하면 우리가 틀린 것이 된다. 확인해 둔 표는 이미 OS 안에 있다(모듈 · 안내가 쓰는 표).
 *
 *  - 여기에 숫자를 새로 적지 않는다. 모두 있는 표에서 읽는다(표를 고치면 여기도 같이 바뀐다).
 *  - 물은 말에 그 이름이 있을 때만, 많아도 여덟 줄. 확인하지 못한 것은 '확인 필요' 라고 같이 보낸다.
 *  - 구독 고객 계정에는 닫힌 전문 모듈(고용지원금 · 정책자금 · 연구소 · 창업감면 · 지원사업)의 기준을 보내지 않는다.
 *  - 답 아래에 무엇을 보고 답했는지(문서 이름 · 확인한 날)를 보인다 — 사람이 열어 볼 수 있게.
 * 물을 때만 불러온다(앱 뼈대가 들고 있지 않게 — client.ts 가 낱말을 먼저 본다).
 */
import { CLAIM_RULES, CLAIM_RULES_CHECKED_ON } from '../tools/employment/lib/claimRules'
import { DEFAULT_PROGRAMS } from '../tools/employment/lib/programs'
import { requiredForLab } from '../tools/labcare/lib/feasibility'
import { KOSME_FUNDS, KOSME_NEXT_ROUND, KOSME_SOURCE, KOSME_TOTAL_LIMIT } from '../tools/policyFunding/kosme/notice2027'
import { SEMAS_FUNDS, SEMAS_SOURCE, SEMAS_TOTAL_LIMIT } from '../tools/policyFunding/semas/notice2027'
import { AGM_CHECKED_ON, AGM_FACTS, AGM_LAW } from './agm'
import { SEASON_ON, SEASON_PROGRAMS, seasonLine, seasonOver } from './grants/season'
import { KEEP_CHECKED_ON, KEEP_RULES, keepRuleText, type KeepKind } from './keepRights'
import { lawBasis } from './lawBasis'
import { PEER_CHECKED_ON, PEER_SOURCE, PEER_URL, peerFactLine } from './peers'
import { INVOICE_CHECKED_ON, INVOICE_FACT, INVOICE_LAW } from './taxInvoice'
import { allStaffSteps, STAFF_CHECKED_ON, type StaffLine } from './staffSteps'
import { filingDate, legalDay, yearDatesOf } from './yearDates'
import { newsAsked, newsFactLines, newsSource, NEWS_CHECKED_ON, type NewsFact } from './yearNews'

export interface RuleFact {
  /** AI 에 보내는 한 줄(서버가 300자에서 자른다) */
  line: string
  /** 화면에 보일 문서 이름 */
  source: string
  url?: string
  /** 원문을 확인한 날 — 세무사 검토본 계산기에서 읽은 값 · 올해 기준을 아직 확인하지 못한 것은 비운다(날짜를 지어내지 않는다) */
  on: string
}

/** 한 번에 보내는 줄 수 */
export const RULE_FACTS_MAX = 8
const HEAD = '확인한 기준'
/** 올해 기준을 공식 문서로 확인하지 못한 것 — '확인한 기준' 이라고 하지 않는다 */
const SOFT = '참고(올해 기준은 확인하지 못했다)'
/** 기준을 보낼 때 맨 끝에 한 줄 — 받은 기준 밖의 숫자를 확인한 것처럼 말하지 않게 */
export const RULE_FACTS_TAIL = "위 '확인한 기준' 의 숫자 · 날짜로 답하고, 그와 다른 숫자를 말하지 않는다. '참고(올해 기준은 확인하지 못했다)' 줄이나 위에 없는 금액 · 비율 · 날짜 · 요건을 말할 때는 그 문장 끝에 '(확인 필요)' 를 붙인다. 기준이 물은 것과 다른 대상 · 제도의 것이면 쓰지 않고 모른다고 말한다. 근거 문서는 대괄호 안에 적힌 이름만 한 번 적는다(적혀 있지 않으면 지어내지 않는다)"
/** 글(문자 · 스레드 · 대본)을 써 달라고 한 말 — 고객이 읽을 글 안에 '(확인 필요)' · 문서 이름이 섞이지 않게 */
export const RULE_FACTS_TAIL_WRITE = "위 '확인한 기준' 과 다른 숫자를 쓰지 않는다. 위에 없는 금액 · 비율 · 날짜는 글에 쓰지 않는다. 쓰는 글 안에는 문서 이름이나 '(확인 필요)' 를 넣지 말고, 확인할 것이 있으면 글 밖에 따로 한 줄로 알린다"
const LINE = 292

/** 대괄호 안에 적을 문서 이름 — 여럿이면 앞의 둘 */
const docName = (source: string): string => {
  const parts = source.split(' · ')
  const two = parts.slice(0, 2).join(' · ')
  return (two.length > 60 ? parts[0] : two).slice(0, 60) + (parts.length > 2 || two.length > 60 ? ' 등' : '')
}
/** 긴 글은 두 줄까지 나눠 보낸다 — 서버가 300자에서 자르면 뒤의 조건이 사라진다. 뒷줄에는 앞줄에 이은 글이라고 적는다(누구 이야기인지 모르는 숫자가 되지 않게) */
function split(name: string, text: string, source: string, max: number, head: string): string[] {
  const doc = ` [${docName(source)}]`
  const room = LINE - head.length - name.length - doc.length - 16
  const out: string[] = []
  let rest = text.replace(/\s+/g, ' ').trim()
  while (rest && out.length < max) {
    if (rest.length <= room) {
      out.push(rest)
      rest = ''
      break
    }
    const cut = Math.max(rest.lastIndexOf(' · ', room), rest.lastIndexOf('. ', room), rest.lastIndexOf(' / ', room))
    const at = cut > room / 2 ? cut : room
    out.push(rest.slice(0, at).trim())
    rest = rest.slice(at).replace(/^[\s·./]+/, '')
  }
  return out.map((t, i) => `${head} — ${name}${i ? '(앞줄에 이어서)' : ''}: ${t}${doc}`)
}
const facts = (name: string, text: string, source: string, on: string, url?: string, max = 2, head = HEAD): RuleFact[] => split(name, text, source, max, head).map((line) => ({ line, source, on, ...(url ? { url } : {}) }))
/** 여럿을 한 줄에 — 줄이 넘치면 한 가지를 통째로 다음 줄로(이름과 숫자가 갈라지지 않게) */
function packed(name: string, rows: readonly string[], source: string, on: string, max = 3): RuleFact[] {
  const room = LINE - HEAD.length - name.length - docName(source).length - 20
  const lines: string[] = []
  for (const r of rows) {
    const last = lines.at(-1)
    if (last !== undefined && last.length + r.length + 3 <= room) lines[lines.length - 1] = `${last} / ${r}`
    else if (lines.length < max) lines.push(r.slice(0, room))
  }
  return lines.map((l) => ({ line: `${HEAD} — ${name}: ${l} [${docName(source)}]`, source, on }))
}

/** 낱말 표 전체를 한 번에 보는 식 */
const any = (list: readonly (readonly [RegExp, unknown])[]): RegExp => new RegExp(list.map(([re]) => re.source).join('|'))

interface Topic {
  re: RegExp
  /** 전문 모듈의 기준 — 구독 고객 계정에는 보내지 않는다 */
  pro?: boolean
  /** 이 낱말이 같이 있으면 아니다 */
  not?: RegExp
  get: (q: string, today: string) => RuleFact[]
}

/* ------------------------------------------------------------------ */
/* 고용지원금                                                             */
/* ------------------------------------------------------------------ */

/** 사람을 부르는 말 + 무엇을 하는지 — 제도 이름을 몰라도 묻는다('육휴 대체로 사람 뽑으면 · 계약직을 정직원으로') */
const SUBSIDY: readonly (readonly [RegExp, string])[] = [
  [/도약\s*장려금|청년.{0,20}참여\s*신청|청년(?!\s*(?:AI|에이아이|인공지능|도약\s*계좌|(?:전용\s*)?창업|사장|대표)).{0,24}(?:도약(?!\s*계좌)|지원금|장려금|보조금|받(?:을|는|나|아|게))|(?:지원금|장려금).{0,16}청년/, 'youth_jump'],
  [/고용\s*촉진|취약\s*계층.{0,16}(?:채용|고용|뽑)/, 'emp_promo'],
  [/계속\s*고용|정년(?!\s*퇴직.{0,8}(?:인사|송별|축하|선물|기념|식))|재고용|고령자?.{0,14}(?:지원금|장려금|고용|채용)|(?:만\s*)?6\d\s*세(?!.{0,20}늘).{0,24}(?:지원금|장려금|계속|고용)/, 'senior_continue'],
  [/시니어\s*인턴|(?:어르신|노인|고령자|(?:만\s*)?6\d\s*세).{0,14}(?:채용|뽑)/, 'senior_intern'],
  [/새일(?![정자])|(?:경력\s*단절|경단녀).{0,24}(?:지원금|장려금|채용|뽑|받)/, 'saeil_women'],
  [/장애인.{0,24}(?:장려금|지원금|받)/, 'disabled_emp'],
  [/정규직\s*전환|(?:계약직|기간제|비정규직|알바|아르바이트|인턴).{0,14}(?:정규직|정직원)/, 'regular_convert'],
  [/4\.5\s*일|워라밸|주\s*4일\s*(?:제|근무제)|근로\s*시간.{0,6}(?:줄이|줄여|단축).{0,14}(?:지원금|장려금)/, 'worklife45'],
  [/(?:육아기|육아).{0,10}단축/, 'parental_reduce'],
  [/육아\s*휴직|육휴/, 'parental_leave'],
  [/대체\s*(?:인력|근로자|직원)|(?:육휴|육아\s*휴직|휴직|출산).{0,10}대체/, 'replace_worker'],
  [/휴직.{0,8}(?:일|업무).{0,4}(?:나눠|나누).{0,24}(?:수당|보전|지원)|업무\s*분담.{0,14}(?:지원금|장려금|수당|얼마|받)|(?:육휴|육아|휴직|출산|동료).{0,16}업무\s*분담/, 'work_share'],
  [/고용\s*유지|휴업/, 'emp_retention'],
  [/일자리\s*함께/, 'job_sharing'],
  [/일\s*경험/, 'work_exp'],
]
/** 사람을 내보낸 적이 있는 회사 — 지원금마다 감원 제한이 있는지 한 줄로(기한 표에서) */
function layoffFacts(): RuleFact[] {
  const list = Object.values(CLAIM_RULES)
  const name = (id: string): string => DEFAULT_PROGRAMS[id]?.name ?? id
  const hard = list.filter((r) => r.layoff.kind === 'restricted').map((r) => `${name(r.programId)}(${r.layoff.window})`)
  const none = list.filter((r) => r.layoff.kind === 'none').map((r) => name(r.programId))
  return facts('감원 이력이 막는 고용지원금', `${hard.join(' / ')}. 감원 제한 조항이 없는 것: ${none.join(' · ')}`, '고용보험법 시행령 · 시행규칙 · 고용노동부 고시 · 지침', CLAIM_RULES_CHECKED_ON)
}

/** 이 표의 지원금 · 공고가 말하는 마지막 해 — 그 뒤에는 '확인한 기준' 이 아니다 */
const LAST_YEAR = '2027'
const overYear = (today: string): boolean => today.slice(0, 4) > LAST_YEAR

function subsidyFacts(id: string, today: string, max: number): RuleFact[] {
  const p = DEFAULT_PROGRAMS[id]
  const r = CLAIM_RULES[id]
  if (!p) return []
  // 올해 기준을 문서로 확인하지 못한 지원금 · 해가 바뀐 뒤 — '확인한 기준' 이라고 하지 않고 확인한 날도 적지 않는다
  const soft = !r || overYear(today)
  const src = soft ? `고용노동부 안내(${r ? LAST_YEAR : '2026'}년) — 올해 기준은 확인 전` : (r.source?.doc ?? '고용노동부 고시 · 지침')
  const on = soft ? '' : (r.source?.checkedOn ?? CLAIM_RULES_CHECKED_ON)
  const url = soft ? undefined : r.source?.url
  const head = soft ? SOFT : HEAD
  const who = `${p.name.replace(/\(사업주\)$/, '')}(회사가 받는 돈)`
  const out = facts(`${who} 금액 · 대상`, p.note, src, on, url, max > 2 ? 2 : 1, head)
  if (r) {
    const more = r.claim.map((c) => c.text).filter((t) => !r.basis.includes(t))
    out.push(...facts(`${who} 신청기한`, [r.basis, ...more, ...(r.layoff.kind === 'none' ? ['감원 제한 없음'] : [])].join(' · '), src, on, url, max > 2 ? 2 : 1, head))
    if (r.layoff.kind === 'restricted') out.push(...facts(`${who} 감원 제한`, r.layoff.window, src, on, url, 1, head))
  }
  return out.slice(0, max)
}
/** 물은 것이 여럿이면 줄을 나눠 쓴다 — 앞의 둘만 답하고 나머지를 말없이 빠뜨리지 않게 */
const each = <T,>(list: readonly T[], f: (x: T, max: number) => RuleFact[]): RuleFact[] => {
  const max = Math.max(1, Math.floor(RULE_FACTS_MAX / Math.max(1, list.length)))
  return list.slice(0, RULE_FACTS_MAX).flatMap((x) => f(x, max).slice(0, max))
}
/** 직원이 나라에서 받는 돈(육아휴직 급여 · 출산전후휴가 급여) — 회사가 받는 지원금과 다른 돈이고 이 표에 없다 */
const STAFF_PAY = /(?:육아\s*휴직|육휴|출산|배우자|휴가|단축|실업).{0,14}급여|급여.{0,10}(?:육아\s*휴직|육휴|상한|하한)|(?:직원|근로자|본인|엄마|아빠|남편|아내)(?:은|는|이|가|한테|에게)?.{0,10}(?:얼마|받는\s*(?:돈|금액|건))/
const COMPANY = /회사(?!원)|사업주|사장|대표|지원금|장려금/
/** 4대보험 가운데 몇 %인지를 물은 말 */
const RATE_ASK = /요율|몇\s*(?:프로|%|퍼)|올랐|올라|부담|바뀌|바뀐/
const lastSaid = (q: string): string => q.split(/[?？]/).map((s) => s.trim()).filter(Boolean).at(-1) ?? q
const staffPay = (q: string): boolean => STAFF_PAY.test(lastSaid(q)) && !COMPANY.test(lastSaid(q))

/* ------------------------------------------------------------------ */
/* 직원 수 · 총회 · 인증                                                   */
/* ------------------------------------------------------------------ */

const STAFF_WORD: readonly (readonly [RegExp, StaffLine])[] = [
  [/(?:^|[^\d])5\s*(?:명|인)|다섯\s*명|(?:^|[^\d])연차(?!료)|(?:연장|야간|야근|휴일|주말|특근|시간\s*외)\s*(?:근로|근무)?\s*수당|(?:부당|직원.{0,6}|함부로)\s*해고|해고\s*(?:통지|사유)/, 5],
  [/(?:^|[^\d])10\s*(?:명|인)|열\s*명|취업\s*규칙|성희롱\s*예방/, 10],
  [/(?:^|[^\d])20\s*(?:명|인)|스무\s*명|안전\s*보건\s*관리\s*담당/, 20],
  [/(?:^|[^\d])30\s*(?:명|인)|서른\s*명|노사\s*협의회|고충\s*처리|채용\s*절차/, 30],
  [/(?:^|[^\d])50\s*(?:명|인)|쉰\s*명|장애인\s*(?:의무|고용\s*의무)/, 50],
]
/** 숫자가 없어도 직원 수로 갈리는 일 */
const STAFF_SURE = /취업\s*규칙|노사\s*협의회|고충|채용\s*절차|(?:^|[^\d])연차(?!료)|수당|안전\s*보건\s*관리|장애인\s*(?:의무|고용\s*의무)|의무\s*고용|해고/
/** '직원이 10명 되면 · 5인 미만' — 숫자만으로는 직원 수 이야기가 아니다('세미나 30명 넘으면') */
const STAFF_TALK = /직원|근로자|상시|사업장|회사|고용|\d\s*인\s*(?:미만|이상|이하|넘|되)/

/** 직원 수는 그저 회사 소개이고 물은 것은 다른 일 — '직원 30명 제조업인데 대환대출 한도' */
const OTHER_ASK = /성희롱|괴롭힘|교육|자금|대출|융자|지원금|장려금|감면|공제|두루누리|연구소/

function staffFacts(q: string): RuleFact[] {
  // '직원 30명인 업체 어디야' 는 내 고객을 찾는 말이다
  if (/(?:업체|고객사|고객|거래처).{0,6}(?:어디|몇\s*곳|누구|목록|찾|있어)/.test(q)) return []
  // 해고예고(수당)는 직원 수와 상관없이 지킬 일이라 이 표에 없다 — '5명부터' 만 보내면 작은 회사는 안 해도 된다고 읽힌다
  if (/해고\s*예고/.test(q)) return []
  const hit = STAFF_WORD.filter(([re]) => re.test(q)).map(([, at]) => at)
  const steps = allStaffSteps().map((x) => x.step).filter((s) => hit.includes(s.at))
  return each(steps, (s, max) => facts(`직원 ${s.at}명부터`, s.duties.map((d) => d.text).join(' · '), [...new Set(s.duties.map((d) => d.source))].join(' · '), STAFF_CHECKED_ON, undefined, Math.min(2, max)))
}

const KEEP_WORD: readonly (readonly [RegExp, KeepKind])[] = [
  [/벤처\s*(?:기업)?\s*(?:확인|인증)?/, 'venture'],
  [/이노\s*비즈/, 'innobiz'],
  [/메인\s*비즈/, 'mainbiz'],
  [/여성\s*기업/, 'women'],
  [/직접\s*생산|직생(?![가-힣]*활)/, 'direct'],
  [/특허/, 'patent'],
  [/실용\s*신안/, 'utility'],
  [/디자인\s*(?:권|등록)/, 'design'],
  [/상표/, 'trademark'],
]
/** 이어 가는 일을 물을 때만 — '벤처 인증 되나 · 특허 아이디어 정리해 줘' 에는 갱신 날을 붙이지 않는다 */
const KEEP_SURE = /갱신|연장|만료|유효|재확인|연차료|등록료|존속|끊/
const KEEP_TALK = /갱신|연장|만료|유효|재확인|다시|언제|며칠|몇\s*년|\d\s*년|해마다|매년|매해|평생|자동|계속|연차료|등록료|유지|끊|존속|끝나|이어|지나|내야|기간/
/** 그 인증을 받으면 좋은 것 · 받을 수 있는지 · 투자 회사 이름 — 갱신 이야기가 아니다 */
const KEEP_NOT = /감면|세금|세액|혜택|가점|업력|되려면|(?:돼|되)야|될\s*수|캐피탈|투자|비용|수수료|걸려|걸리|걸릴|심사|준비\s*서류|서류\s*준비/
const keepAsked = (q: string): boolean => KEEP_SURE.test(q) || (KEEP_TALK.test(q) && !KEEP_NOT.test(q))

/* ------------------------------------------------------------------ */
/* 정책자금 · 사업                                                         */
/* ------------------------------------------------------------------ */

const KOSME_WORD: readonly (readonly [RegExp, keyof typeof KOSME_FUNDS])[] = [
  [/청년\s*(?:전용\s*)?창업\s*자금|청년\s*창업.{0,6}(?:융자|대출)/, 'youth'],
  [/창업\s*기업\s*(?:지원)?\s*(?:융자|자금)|창업\s*기반/, 'startup'],
  [/기술\s*(?:혁신\s*)?(?:개발|사업화).{0,6}(?:융자|자금)|개발\s*기술/, 'tech'],
  [/혁신\s*성장\s*(?:지원|자금)/, 'growth'],
  [/스마트\s*(?:공장)?.{0,4}(?:융자|자금)|제조\s*현장\s*스마트/, 'smart'],
  [/(?:신시장|수출).{0,8}(?:융자|자금|대출)/, 'export'],
  [/사업\s*전환/, 'convert'],
  [/구조\s*개선/, 'restructure'],
  [/재창업\s*자금|재도전\s*(?:자금|융자)/, 'restart'],
  [/^(?!.*(?:소진공|소상공인)).*(?:긴급\s*경영|경영\s*안정\s*자금)/, 'emergency'],
  [/재해/, 'disaster'],
  [/팩토링|매출\s*채권(?!\s*보험)/, 'factoring'],
]
const SEMAS_WORD: readonly (readonly [RegExp, keyof typeof SEMAS_FUNDS])[] = [
  [/성장\s*촉진/, 'growth'],
  [/신용\s*취약/, 'weak'],
  [/재도전\s*특별/, 'again'],
  [/대환/, 'swap'],
  [/일시적|경영\s*애로/, 'hard'],
]

const KOSME_ALL = `${KOSME_TOTAL_LIMIT.base} · ${KOSME_TOTAL_LIMIT.local} · 여성기업 · 장애인기업 · 사회적경제기업처럼 우대 대상이면 ${KOSME_TOTAL_LIMIT.raised}`
const KOSME_DOC = `${KOSME_SOURCE.title}(${KOSME_SOURCE.no})`
const SEMAS_DOC = `${SEMAS_SOURCE.title}(${SEMAS_SOURCE.no})`
/** 다른 기관의 돈 · 회사와 대표님 사이의 돈 — 중진공 · 소진공 한도를 붙이지 않는다 */
const OTHER_MONEY = /신보|신용\s*보증|기보|기술\s*보증|디딤돌|버팀목|보금자리|전세|주택|은행|신용\s*대출|담보\s*대출|회사\s*(?:돈|자금)|법인\s*(?:돈|통장)|가지급|(?:경기|강원|충북|충남|전북|전남|경북|경남|제주)도?\s|(?:서울|부산|대구|인천|광주|대전|울산|세종)시?\s.{0,12}(?:육성|경영|안정|자금)|[가-힣]{2,4}(?:시|군|구|도)청|지자체/
const OURS_MONEY = /중진공|소진공|정책\s*자금|소상공인/

function fundFacts(q: string, today: string): RuleFact[] {
  if (overYear(today) || (OTHER_MONEY.test(q) && !OURS_MONEY.test(q))) return []
  const out: RuleFact[] = []
  for (const [re, key] of KOSME_WORD) {
    const f = re.test(q) ? KOSME_FUNDS[key] : null
    if (f) out.push(...facts(`중진공 ${f.name}(2027년)`, `대상 ${f.who} · 공고 한도 ${f.limit} · 금리 ${f.rate} · 기간 ${f.term} · ${KOSME_NEXT_ROUND}`, KOSME_DOC, KOSME_SOURCE.checkedOn, undefined, 1))
  }
  for (const [re, key] of SEMAS_WORD) {
    const f = re.test(q) ? SEMAS_FUNDS[key] : null
    if (f) out.push(...facts(`소상공인 ${f.name}(2027년)`, `대상 ${f.who} · 공고 한도 ${f.limit} · 금리 ${f.rate} · 기간 ${f.term} · ${f.way}${f.opensOn ? ` · 접수 ${Number(f.opensOn.slice(5, 7))}월 ${Number(f.opensOn.slice(8))}일부터` : ''}`, SEMAS_DOC, SEMAS_SOURCE.checkedOn, undefined, 1))
  }
  const much = /한도|얼마|최대|몇\s*억/.test(q)
  const rate = /금리|이자|이율|몇\s*(?:%|퍼센트|프로)/.test(q)
  const small = /소상공인|소진공|가게|식당|매장|카페/.test(q)
  // '제조업 시설자금 얼마까지 빌려 · 정책자금 금리 얼마야' — 자금 이름을 모른다. 물은 것(한도 · 금리)을 자금마다
  if (!out.length && (much || rate) && /(?:시설|운전)\s*자금|융자|대출|빌리|빌려|정책\s*자금|중진공|소진공/.test(q)) {
    const line = (f: { name: string; who: string; limit: string; rate: string }): string => (rate ? `${f.name} ${f.rate}${/한도|몇\s*억/.test(q) ? ` · ${f.limit}` : ''}` : `${f.name} — ${f.who} · ${f.limit}`)
    const what = rate ? '금리' : '공고 한도'
    const list = small ? [SEMAS_FUNDS.growth, SEMAS_FUNDS.weak, SEMAS_FUNDS.hard, SEMAS_FUNDS.swap] : [KOSME_FUNDS.startup, KOSME_FUNDS.youth, KOSME_FUNDS.tech, KOSME_FUNDS.growth, KOSME_FUNDS.emergency]
    out.push(...packed(small ? `소상공인 자금별 ${what}(2027년)` : `중진공 자금별 ${what}(2027년)`, list.map(line), small ? SEMAS_DOC : KOSME_DOC, small ? SEMAS_SOURCE.checkedOn : KOSME_SOURCE.checkedOn))
  }
  if (much && !rate && !small && /중진공|정책\s*자금|(?:시설|운전)\s*자금|융자|빌/.test(q)) out.push(...facts('중진공 기업마다 모두 더한 한도', KOSME_ALL, KOSME_DOC, KOSME_SOURCE.checkedOn, undefined, 1))
  if (much && !rate && /소상공인|소진공/.test(q)) out.push(...facts('소상공인 정책자금 모두 더한 한도', SEMAS_TOTAL_LIMIT, SEMAS_DOC, SEMAS_SOURCE.checkedOn, undefined, 1))
  return out.slice(0, 5)
}

/** 사업 이름의 알맹이가 물은 말에 있나 — '초기창업패키지 · 혁신바우처' */
const bare = (t: string): string => t.replace(/\([^()]*\)/g, '').replace(/\s*(?:\d+차|사업|지원사업|프로젝트|프로그램)\s*$/g, '').replace(/\s/g, '')
/** 사람이 부르는 짧은 이름 → 표의 사업(여럿일 수 있다) */
const SEASON_CALL: readonly (readonly [RegExp, readonly string[]])[] = [
  [/수출\s*바우처/, ['export-voucher-trade', 'export-voucher-base']],
  [/스마트\s*공장/, ['smart-factory-together', 'automation']],
  [/로봇(?!\s*청소)/, ['robot']],
  [/수출.{0,16}(?:지원|사업|도움)|(?:지원|사업).{0,10}수출/, ['export-growth-1', 'export-voucher-base']],
  [/(?:연구\s*과제|기술\s*개발|R\s*&\s*D).{0,10}(?:지원|사업|과제)/i, ['rnd-startup', 'rnd-promising']],
  [/해외\s*인증|인증\s*획득/, ['overseas-cert-1']],
  [/디딤돌(?!.{0,6}(?:대출|금리|전세))|창업\s*성장\s*(?:기술)?/, ['rnd-startup']],
  [/재도전\s*성공/, ['startup-again']],
  [/스마트\s*상점/, ['micro-smart-shop']],
]
function seasonFacts(q: string, today: string): RuleFact[] {
  if (overYear(today)) return []
  const flat = q.replace(/\s/g, '')
  const call = SEASON_CALL.filter(([re]) => re.test(q)).flatMap(([, keys]) => keys)
  const hit = SEASON_PROGRAMS.filter((p) => call.includes(p.key) || p.find.test(q) || p.find.test(flat) || (bare(p.title).length >= 4 && flat.includes(bare(p.title))))
  const open = hit.filter((p) => !seasonOver(p, today))
  // 접수가 지난 사업뿐이면 지났다고 — '1월 공고 예정' 을 7월에 앞날처럼 말하지 않게
  return (open.length ? open : hit)
    .slice(0, 4)
    .flatMap((p) => facts(p.title, `${seasonOver(p, today) ? '올해 이 접수는 지났다(다음 접수는 새 공고로 확인) — 지난 공고: ' : ''}${seasonLine(p)}`, `공고 ${p.doc}`, SEASON_ON, undefined, 1))
}

/* ------------------------------------------------------------------ */
/* 세금 · 연구소                                                          */
/* ------------------------------------------------------------------ */

/** 계산 기준표(설정 › 계산 기준표와 같은 값) — 세무사 검토본 계산기에서 읽은 칸은 확인한 날을 적지 않는다 */
const sectionFacts = (id: string, name: string, pick: (label: string) => boolean, on = '', say: (label: string) => string = (l) => l): RuleFact[] => {
  const s = lawBasis().find((x) => x.id === id)
  if (!s) return []
  const rows = s.rows.filter((r) => pick(r.label)).map((r) => `${say(r.label)} ${r.value}`)
  return packed(name, rows, s.basis.replace(/^세무사 검토본 계산기 그대로 — /, '세무사 검토를 마친 계산기 · '), on, 4)
}
/** 물은 말에 적힌 창업한 해 — 안 말했으면 0 */
function foundedIn(q: string, today: string): number {
  const now = Number(today.slice(0, 4))
  const said = /(20\d\d)\s*년|(\d+|한|두|세|네|다섯)\s*년\s*(?:전|된|째|차|됐)|(재작년)|(작년|지난해)|(올해|이번\s*해)/.exec(q)
  const ago: Record<string, number> = { 한: 1, 두: 2, 세: 3, 네: 4, 다섯: 5 }
  return !said ? 0 : said[1] ? Number(said[1]) : said[2] ? now - (ago[said[2]] ?? Number(said[2])) : said[3] ? now - 2 : said[4] ? now - 1 : now
}
/**
 * 창업감면 — 창업한 해로 표가 갈린다. 지금 묻는 고객의 대부분은 2025년까지 창업한 회사다.
 * 해를 말했으면 그 해 표만, 안 말했으면 세 해를 모두(어느 해 것인지 이름과 함께).
 */
function startupFacts(q: string, today: string): RuleFact[] {
  const year = foundedIn(q, today)
  const mine = (l: string): boolean => (!year ? /^20\d\d/.test(l) : year <= 2025 ? /^2025년까지/.test(l) : year === 2026 ? /^2026~/.test(l) : /^2027~/.test(l))
  const pick = (l: string): boolean => (/지방세|취득세|재산세/.test(q) ? /취득세/.test(l) : /벤처/.test(q) ? /벤처/.test(l) : /추계/.test(l) || mine(l))
  return sectionFacts('startup', '창업중소기업 세액감면(법인세 · 소득세 5년 · 창업한 해로 표가 다르다)', pick, NEWS_CHECKED_ON, (l) => l.replace(/^2026~/, '2026년에 창업 ·').replace(/^2027~/, '2027년부터 창업 ·'))
}
const LAB_BASE: Parameters<typeof requiredForLab>[0] = { companySize: '소기업', isVenture: false, isResearcherFounded: false, businessMonths: 60, becameMediumWithinYear: false, isOverseasLab: false }
const labNeed = (x: Partial<typeof LAB_BASE>): number => requiredForLab({ ...LAB_BASE, ...x })
const labText = (): string =>
  `기업부설연구소 연구전담요원 최소 인원 — 소기업 ${labNeed({})}명(창업 3년 안 ${labNeed({ businessMonths: 24 })}명) · 중기업 ${labNeed({ companySize: '중기업' })}명(소기업에서 바뀐 지 1년 안 ${labNeed({ companySize: '중기업', becameMediumWithinYear: true })}명) · 중견기업 ${labNeed({ companySize: '중견기업' })}명 · 대기업 ${labNeed({ companySize: '대기업' })}명 · 벤처기업 ${labNeed({ companySize: '중기업', isVenture: true })}명 · 연구개발전담부서는 1명`

/** '3월 결산 · 6월 말 결산법인' — 말한 결산월(안 말했으면 0) */
const settleSaid = (q: string): number => {
  const m = /(1[0-2]|[1-9])\s*월\s*말?\s*결산/.exec(q)
  return m ? Number(m[1]) : 0
}
const LAW_TAX = '국세기본법 · 법인세법 · 소득세법 · 부가가치세법'
/** 신고일 — 법인 · 개인 · 간이 · 성실신고가 저마다 다르다. 물은 사람의 것만, 모르면 둘 다 */
function filingFacts(q: string, today: string): RuleFact[] {
  const md = (d: string): string => `${Number(d.slice(0, 4))}년 ${Number(d.slice(5, 7))}월 ${Number(d.slice(8))}일`
  const next = (mmdd: string): string => {
    const y = Number(today.slice(0, 4))
    const now = legalDay(`${y}-${mmdd}`)
    return md(now >= today ? now : legalDay(`${y + 1}-${mmdd}`))
  }
  if (/간이\s*과세/.test(q)) return facts('간이과세자 부가세 신고일', `한 해(1월 1일 ~ 12월 31일)를 한 번에 — 다음 신고 ${next('01-25')}. 앞의 여섯 달에 세금계산서를 발행했으면 ${next('07-25')}에 예정신고도`, LAW_TAX, NEWS_CHECKED_ON, undefined, 1)
  const person = /종합\s*소득|종소세|소득세|개인|사장님|가게|카페|식당|미용실|프리랜서/.test(q)
  const company = /법인/.test(q)
  const end = settleSaid(q) || 12
  const until = `${Number(today.slice(0, 4)) + 1}-${today.slice(5, 7)}`
  const one = (type: 'corporation' | 'individual'): RuleFact[] => {
    const corp = type === 'corporation'
    const settle = corp ? end : 12
    const main = filingDate(type, today, '', settle)
    const base = { type, companyName: '', industry: '', establishedAt: '', vatSeen: true, vatFreeSeen: false, settle }
    const vat = /부가/.test(q)
    const rows = yearDatesOf(base, today, until).filter((d) => d.office && d.date && (vat ? /부가/.test(d.title) : /중간\s*예납/.test(q) ? /중간/.test(d.title) : true))
    const list = vat || /중간\s*예납/.test(q) ? rows : [{ title: main.name, date: main.date }, ...rows]
    const text = list.sort((a, b) => a.date.localeCompare(b.date)).map((d) => `${d.title} ${md(d.date)}`).join(' · ')
    return text ? facts(corp ? `법인(${settle}월 결산) 신고일` : '개인사업자 신고일', `${text}${corp && settle === 12 && !vat ? ' — 결산월이 다르면 날도 다르다(결산 달의 말일부터 석 달)' : ''}`, LAW_TAX, NEWS_CHECKED_ON, undefined, 1) : []
  }
  // 성실신고확인 대상은 한 달 더 — 보통 날짜를 같이 보내면 그 날로 답한다
  if (/성실/.test(q)) return facts('성실신고확인 대상의 신고일', `개인(종합소득세)은 6월 30일까지 — 다음 신고 ${next('06-30')}${person && !company ? '' : ' · 법인은 결산 달의 말일부터 넉 달(12월 결산이면 4월 30일)'}`, '소득세법 제70조의2 · 법인세법 제60조', NEWS_CHECKED_ON, undefined, 1)
  if (company && person) return [...one('corporation'), ...one('individual')]
  if (company || (/법인세/.test(q) && !person) || settleSaid(q)) return one('corporation')
  return person ? one('individual') : [...one('corporation'), ...one('individual')]
}

/* ------------------------------------------------------------------ */
/* 표                                                                   */
/* ------------------------------------------------------------------ */

/** 세율 네 개만 보내면 구간을 AI 가 지어낸다 */
const corpRate = (): string => {
  const s = lawBasis().find((x) => x.id === 'corp')
  return s ? `${s.note?.split(' — ')[0] ?? ''} · ${s.basis.split(' — ')[1] ?? ''}` : ''
}
const MUCH = /얼마|몇\s*(?:%|퍼센트|프로|이야|이에요)|율|구간|최고|공제|세금/
const TOPICS: readonly Topic[] = [
  // D-1117 업종 평균 비율 — 한국은행 공식 표
  { re: /비율|이익률|마진|이자\s*보상|증가율|성장률/, get: (q) => { const line = peerFactLine(q); return line ? facts('같은 업종 중소기업의 비율', line, PEER_SOURCE, PEER_CHECKED_ON, PEER_URL, 1) : [] } },
  { re: any(SUBSIDY), pro: true, get: (q, today) => (staffPay(q) ? [] : each(SUBSIDY.filter(([re]) => re.test(q)), ([, id], max) => subsidyFacts(id, today, max))) },
  { re: /(?:권고\s*사직|감원|해고|구조\s*조정|내보낸|내보냈|자른|잘랐).{0,40}(?:지원금|장려금)|(?:지원금|장려금).{0,40}(?:권고\s*사직|감원|해고|내보)/, pro: true, get: (_, today) => (overYear(today) ? [] : layoffFacts()) },
  { re: any(STAFF_WORD), get: (q) => (STAFF_SURE.test(q) || (STAFF_TALK.test(q) && !any(SUBSIDY).test(q) && !OTHER_ASK.test(q)) ? staffFacts(q) : []) },
  { re: any(KEEP_WORD), get: (q) => (keepAsked(q) ? each(KEEP_WORD.filter(([re]) => re.test(q)), ([, k]) => facts(KEEP_RULES[k].label, keepRuleText(k), KEEP_RULES[k].law, KEEP_CHECKED_ON, KEEP_RULES[k].url || undefined, 1)) : []) },
  { re: /주주\s*총회|정기\s*총회|주총|소집\s*통지|중임|연임|(?:임원|이사|감사(?!합|해|드|하|인사|한)|등기).{0,10}(?:임기|보수|등기|변경)/, get: () => facts('정기 주주총회 · 임원 임기', AGM_FACTS, AGM_LAW, AGM_CHECKED_ON, 'https://www.law.go.kr/법령/상법') },
  { re: /자금|융자|대출|빌리|빌려|중진공|소진공/, pro: true, get: fundFacts },
  { re: /연구\s*(?:소|전담|개발\s*전담)/, not: /세액\s*공제/, pro: true, get: (q) => (/몇\s*명|인원|요건|조건|기준|전담|설립|만들|세우|필요/.test(q) ? facts('기업부설연구소', labText(), '기업부설연구소 신고 업무편람(KOITA) · 2026.2.1 시행 법', '', undefined, 1) : []) },
  { re: /연구\s*(?:인력\s*)?개발비|연구.{0,8}(?:세액|세금)|R\s*&\s*D.{0,6}(?:세액|세금)/i, pro: true, get: () => sectionFacts('rnd', '연구개발비 세액공제(중소기업)', () => true, NEWS_CHECKED_ON) },
  { re: /창업.{0,30}(?:감면|세금|법인세|소득세|취득세)|감면.{0,14}창업|벤처.{0,16}(?:감면|세금)|창감(?![가-힣])|(?:법인|회사|사업).{0,8}(?:세운|차린|만든|세웠|차렸).{0,24}감면/, pro: true, get: startupFacts },
  { re: /고용\s*(?:증대\s*)?(?:세액\s*공제|증대)|(?:사람|직원|고용|인원|채용).{0,12}(?:늘|뽑|채용).{0,20}(?:세금|세액|공제|깎)/, pro: true, get: () => sectionFacts('employ', '통합고용세액공제(중소기업 1명당 · 1 → 2 → 3년 차)', () => true, NEWS_CHECKED_ON) },
  { re: /인정\s*이자|가지급금.{0,12}(?:이자|%|율|퍼센트|프로)/, get: () => sectionFacts('loan', '가지급금', (l) => /인정이자/.test(l)) },
  { re: /비상장\s*주식|주식\s*(?:가치|평가|값)|우리\s*회사\s*주식/, not: /양도\s*(?:소득)?세|팔면|팔\s*때/, get: (q) => (/평가|가치|계산|값|얼마|어떻게/.test(q) ? sectionFacts('loan', '비상장주식 평가', (l) => !/인정이자/.test(l)) : []) },
  { re: /증여|상속|물려|승계|(?:아들|딸|자녀|자식|배우자|아내|남편|와이프|손주).{0,14}(?:주면|줄\s*때|주려|준다|주는|이체|보내)/, not: /가산세|과태료|벌금|급여|휴가|출산|육아|창업\s*자금/, get: (q) => (/가업|승계|회사.{0,8}물려/.test(q) ? (MUCH.test(q) || /한도|요건|조건|기한|언제/.test(q) ? sectionFacts('inherit', '가업승계 증여특례 · 가업상속공제', (l) => /^가업/.test(l), NEWS_CHECKED_ON) : []) : MUCH.test(q) ? sectionFacts('inherit', '상속세 · 증여세', (l) => !/가업|자기주식|신고세액/.test(l)) : []) },
  { re: /소득세|종소세|법인세.{0,24}개인|개인\s*사업자?.{0,8}세금/, not: /감면|신고|언제|기한|중간\s*예납|퇴직|양도|원천/, get: (q) => (MUCH.test(q) ? sectionFacts('income', '소득세 기본세율', (l) => !/퇴직급여|Gross/.test(l)) : []) },
  { re: /법인세/, not: /감면|신고|언제|기한|중간\s*예납/, get: (q) => (MUCH.test(q) ? facts('법인세율', corpRate(), '법인세법 제55조(법률 제21217호)', NEWS_CHECKED_ON, undefined, 1) : []) },
  { re: /(?:법인세|소득세|종소세|부가\s*(?:가치)?세|부가세).{0,18}(?:언제|며칠|기한|신고|마감|납부|내는\s*날)|중간\s*예납|(?:언제|며칠).{0,14}(?:법인세|소득세|부가\s*(?:가치)?세)/, not: /세금\s*계산서|양도|상속|증여|원천|지방|재산세|취득세|가산세|과태료/, get: filingFacts },
  { re: /세금\s*계산서|계산서\s*(?:발행|끊)/, get: (q) => (/언제|며칠|기한|까지|늦|깜빡|다음\s*달|지났|못\s*(?:했|끊)|안\s*(?:했|끊)/.test(q) ? facts('세금계산서 발행 기한', INVOICE_FACT, INVOICE_LAW, INVOICE_CHECKED_ON, undefined, 1) : []) },
]

/** 다르게 부른 말 → 올해 바뀐 것 표가 아는 이름 */
const NEWS_CALL: readonly (readonly [RegExp, string])[] = [
  [/시급|알바비|아르바이트\s*(?:비|급여)|주휴/, '최저임금'],
  [/^(?!.*(?:일회성|한\s*번|기타\s*소득|신고|납부|언제)).*(?:외주|강사료|용역비?|디자이너|작가|개발자|사업\s*소득).{0,20}(?:떼|뗀|공제하|원천|세금|몇\s*(?:프로|%|퍼센트))/, '프리랜서'],
  [/육휴/, '육아휴직'],
  [/지원\s*사업.{0,10}(?:뭐|무엇|어떤|언제|있어|있나|추천)|(?:수출|창업|제조|소상공인).{0,10}지원\s*금.{0,10}(?:뭐|무엇|어떤|언제|있어|있나|추천)/, '지원사업 언제'],
]

/** 물은 말에 맞는 확인한 기준 — basic 은 구독 고객 계정 */
export function factsAsked(text: string, today: string, opts: { basic?: boolean } = {}): RuleFact[] {
  const q = text.replace(/\s+/g, ' ')
  // 안부 · 축하 글에는 제도 낱말이 들어 있어도 기준이 필요 없다
  if (/안부|축하|위로|응원|인사말|송별|감사\s*(?:인사|문자|글)|(?:일정|미팅|약속|상담).{0,20}(?:옮겨|잡아|넣어|미뤄|바꿔)\s*(?:줘|주)/.test(q)) return []
  const out: RuleFact[] = []
  const add = (f: RuleFact) => {
    if (!out.some((o) => o.line === f.line)) out.push(f)
  }
  for (const t of TOPICS) if (t.re.test(q) && !t.not?.test(q) && !(t.pro && opts.basic)) for (const f of t.get(q, today)) add(f)
  if (!opts.basic) for (const f of seasonFacts(q, today)) add(f)
  const call = NEWS_CALL.filter(([re]) => re.test(q)).map(([, w]) => w)
  const news: NewsFact[] = newsAsked([q, ...call].join(' '), today)
  // '정책자금 1월에 언제 신청해' — 어느 기관인지 안 말했으면 두 기관의 접수일을 같이
  if (!news.length && /정책\s*자금/.test(q) && /언제|접수|신청|기간|날짜|일정|며칠/.test(q)) news.push(...newsAsked('중진공 소진공', today))
  const pay = staffPay(q)
  for (const n of news.slice(0, 4)) {
    // 지난 접수일만 남은 표 · 줄이 모두 지난 표는 보내지 않는다 · 직원이 받는 급여를 물었으면 회사가 받는 지원금을 보내지 않는다
    if (!n.lines.length || (n.until && today > n.until && n.id !== 'kosme') || (pay && (n.id === 'childcare' || (n.id === 'insure' && !RATE_ASK.test(q)))) || (n.id === 'insure' && /취득|상실|신고|언제|기한/.test(q) && !RATE_ASK.test(q)) || (n.id === 'freelance' && /종합\s*소득|종소세|신고/.test(q)) || (n.id === 'startup' && foundedIn(q, today) > 0 && foundedIn(q, today) < 2027)) continue
    add({ line: newsFactLines(n), source: newsSource(n), on: NEWS_CHECKED_ON })
  }
  return out.slice(0, RULE_FACTS_MAX)
}

/**
 * D-1115 글 쓰는 자료의 사실 칸에 — 주제에 걸린 확인한 기준. 올해 달라진 것(yearNews)은 글 쓰는 화면이 이미 따로 싣는다.
 * 주제는 묻는 말이 아니라 이름('벤처기업 인증')이라, 인증 · 권리는 이어 가는 날을 묻는 것으로 본다.
 */
export function factsForWriting(topic: string, today: string, opts: { basic?: boolean } = {}): { text: string; sources: RuleSource[] } {
  const t = topic.trim()
  const list = t ? factsAsked(`${t} 유효기간`, today, opts).filter((f) => f.line.startsWith(HEAD)).slice(0, 4) : []
  return { text: list.map((f) => `${f.line.slice(HEAD.length + 3)}`).join('\n'), sources: ruleSources(list) }
}

export interface RuleSource {
  name: string
  url?: string
  on?: string
  /** 올해 기준을 아직 문서로 확인하지 못한 참고 */
  soft?: true
}
/** 답 아래에 보일 문서 — 같은 문서는 한 번 */
export function ruleSources(list: readonly RuleFact[]): RuleSource[] {
  const out: RuleSource[] = []
  for (const f of list) if (!out.some((x) => x.name === f.source)) out.push({ name: f.source, ...(f.url ? { url: f.url } : {}), ...(f.on ? { on: f.on } : {}), ...(f.line.startsWith(SOFT) ? { soft: true as const } : {}) })
  return out
}
