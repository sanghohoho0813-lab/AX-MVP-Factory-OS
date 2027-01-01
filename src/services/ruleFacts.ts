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
import { SEASON_ON, SEASON_PROGRAMS, seasonLine } from './grants/season'
import { KEEP_CHECKED_ON, KEEP_RULES, keepRuleText, type KeepKind } from './keepRights'
import { lawBasis } from './lawBasis'
import { INVOICE_CHECKED_ON, INVOICE_FACT, INVOICE_LAW } from './taxInvoice'
import { allStaffSteps, STAFF_CHECKED_ON, type StaffLine } from './staffSteps'
import { filingDate, yearDatesOf } from './yearDates'
import { newsAsked, newsFactLines, newsSource, NEWS_CHECKED_ON, type NewsFact } from './yearNews'

export interface RuleFact {
  /** AI 에 보내는 한 줄(서버가 300자에서 자른다) */
  line: string
  /** 화면에 보일 문서 이름 */
  source: string
  url?: string
  /** 원문을 확인한 날 — 세무사 검토본 계산기에서 읽은 값은 비운다(날짜를 지어내지 않는다) */
  on: string
}

/** 한 번에 보내는 줄 수 */
export const RULE_FACTS_MAX = 8
/** 기준을 보낼 때 맨 끝에 한 줄 — 받은 기준 밖의 숫자를 확인한 것처럼 말하지 않게 */
export const RULE_FACTS_TAIL = "위 '확인한 기준' 과 다른 숫자를 말하지 않는다. 거기에 없는 금액 · 비율 · 날짜 · 요건을 말할 때는 그 문장 끝에 '(확인 필요)' 를 붙이고, 답에 근거 문서 이름을 한 번 적는다"
const LINE = 292
const HEAD = '확인한 기준(이 숫자 · 날짜로 답한다)'

/** 긴 글은 두 줄까지 나눠 보낸다 — 서버가 300자에서 자르면 뒤의 조건이 사라진다 */
function split(name: string, text: string, max = 2): string[] {
  const room = LINE - HEAD.length - name.length - 6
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
  return out.map((t) => `${HEAD} — ${name}: ${t}`)
}
const facts = (name: string, text: string, source: string, on: string, url?: string, max = 2): RuleFact[] => split(name, text, max).map((line) => ({ line, source, on, ...(url ? { url } : {}) }))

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
  [/도약\s*장려금|청년.{0,24}(?:도약|지원금|장려금|보조금|받)|(?:지원금|장려금).{0,16}청년/, 'youth_jump'],
  [/고용\s*촉진|취약\s*계층.{0,16}(?:채용|고용|뽑)/, 'emp_promo'],
  [/계속\s*고용|정년|재고용|고령자?.{0,14}(?:지원금|장려금|고용|채용)|(?:만\s*)?6\d\s*세.{0,24}(?:지원금|장려금|받|계속|고용)/, 'senior_continue'],
  [/시니어\s*인턴|(?:어르신|노인|고령자|(?:만\s*)?6\d\s*세).{0,14}(?:채용|뽑)/, 'senior_intern'],
  [/새일|(?:경력\s*단절|경단녀).{0,24}(?:지원금|장려금|채용|뽑|받)/, 'saeil_women'],
  [/장애인.{0,24}(?:장려금|지원금|받)/, 'disabled_emp'],
  [/정규직\s*전환|(?:계약직|기간제|비정규직|알바|아르바이트|인턴).{0,14}(?:정규직|정직원)/, 'regular_convert'],
  [/4\.5\s*일|워라밸|주\s*4일|근로\s*시간.{0,6}(?:줄이|줄여|단축).{0,14}(?:지원금|장려금)/, 'worklife45'],
  [/(?:육아기|육아).{0,10}단축/, 'parental_reduce'],
  [/육아\s*휴직|육휴/, 'parental_leave'],
  [/대체\s*(?:인력|근로자|직원)|(?:육휴|육아\s*휴직|휴직|출산).{0,10}대체/, 'replace_worker'],
  [/업무\s*분담/, 'work_share'],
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

function subsidyFacts(id: string): RuleFact[] {
  const p = DEFAULT_PROGRAMS[id]
  const r = CLAIM_RULES[id]
  if (!p) return []
  const src = r?.source?.doc ?? '고용노동부 안내(2026년 기준)'
  const on = r?.source?.checkedOn ?? CLAIM_RULES_CHECKED_ON
  const tail = r ? '' : ' · 2027년 기준은 공식 문서로 확인하지 못했다 — 확인 필요라고 말한다'
  const out = facts(`${p.name} 금액 · 대상`, `${p.note}${tail}`, src, on, r?.source?.url)
  if (r) {
    const more = r.claim.map((c) => c.text).filter((t) => !r.basis.includes(t))
    out.push(...facts(`${p.name} 신청기한`, [r.basis, ...more, ...(r.layoff.kind === 'none' ? ['감원 제한 없음'] : [])].join(' · '), src, on, r.source?.url))
    if (r.layoff.kind === 'restricted') out.push(...facts(`${p.name} 감원 제한`, r.layoff.window, src, on, r.source?.url, 1))
  }
  return out
}

/* ------------------------------------------------------------------ */
/* 직원 수 · 총회 · 인증                                                   */
/* ------------------------------------------------------------------ */

const STAFF_WORD: readonly (readonly [RegExp, StaffLine])[] = [
  [/(?:^|[^\d])5\s*(?:명|인)|다섯\s*명|연차(?!료)|(?:연장|야간|야근|휴일|주말|특근|시간\s*외)\s*(?:근로|근무)?\s*수당|(?:부당|직원.{0,6}|함부로)\s*해고|해고\s*(?:예고|통지|사유)/, 5],
  [/(?:^|[^\d])10\s*(?:명|인)|열\s*명|취업\s*규칙|성희롱\s*예방/, 10],
  [/(?:^|[^\d])20\s*(?:명|인)|스무\s*명|안전\s*보건\s*관리\s*담당/, 20],
  [/(?:^|[^\d])30\s*(?:명|인)|서른\s*명|노사\s*협의회|고충\s*처리|채용\s*절차/, 30],
  [/(?:^|[^\d])50\s*(?:명|인)|쉰\s*명|장애인\s*(?:의무|고용\s*의무)/, 50],
]
/** 숫자가 없어도 직원 수로 갈리는 일 */
const STAFF_SURE = /취업\s*규칙|성희롱|노사\s*협의회|고충|채용\s*절차|연차(?!료)|수당|안전\s*보건\s*관리|의무|해고/
/** '직원이 10명 되면 · 5인 미만' — 숫자만으로는 직원 수 이야기가 아니다 */
const STAFF_TALK = /직원|근로자|인원|상시|사업장|회사|미만|이상|넘|되면|부터/

function staffFacts(q: string): RuleFact[] {
  // '직원 30명인 업체 어디야' 는 내 고객을 찾는 말이다
  if (/(?:업체|고객사|고객|거래처).{0,6}(?:어디|몇\s*곳|누구|목록|찾|있어)/.test(q)) return []
  const hit = STAFF_WORD.filter(([re]) => re.test(q)).map(([, at]) => at)
  return allStaffSteps().map((x) => x.step).filter((s) => hit.includes(s.at)).slice(0, 2).flatMap((s) => facts(`직원 ${s.at}명부터`, s.duties.map((d) => d.text).join(' · '), [...new Set(s.duties.map((d) => d.source))].join(' · '), STAFF_CHECKED_ON))
}

const KEEP_WORD: readonly (readonly [RegExp, KeepKind])[] = [
  [/벤처\s*(?:기업)?\s*(?:확인|인증)?/, 'venture'],
  [/이노\s*비즈/, 'innobiz'],
  [/메인\s*비즈/, 'mainbiz'],
  [/여성\s*기업/, 'women'],
  [/직접\s*생산/, 'direct'],
  [/특허/, 'patent'],
  [/실용\s*신안/, 'utility'],
  [/디자인\s*(?:권|등록)/, 'design'],
  [/상표/, 'trademark'],
]
/** 이어 가는 일을 물을 때만 — '벤처 인증 되나 · 특허 아이디어 정리해 줘' 에는 갱신 날을 붙이지 않는다 */
const KEEP_TALK = /갱신|연장|만료|유효|재확인|다시|언제|며칠|몇\s*년|\d\s*년|해마다|매년|매해|평생|자동|계속|연차료|등록료|유지|끊|존속|끝나|이어|지나|내야/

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
  [/긴급\s*경영|경영\s*안정\s*자금/, 'emergency'],
  [/재해/, 'disaster'],
  [/팩토링|매출\s*채권/, 'factoring'],
]
const SEMAS_WORD: readonly (readonly [RegExp, keyof typeof SEMAS_FUNDS])[] = [
  [/성장\s*촉진/, 'growth'],
  [/신용\s*취약/, 'weak'],
  [/재도전\s*특별/, 'again'],
  [/대환/, 'swap'],
  [/일시적|경영\s*애로/, 'hard'],
]

const KOSME_DOC = `${KOSME_SOURCE.title}(${KOSME_SOURCE.no})`
const SEMAS_DOC = `${SEMAS_SOURCE.title}(${SEMAS_SOURCE.no})`

function fundFacts(q: string): RuleFact[] {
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
  const small = /소상공인|소진공|가게|식당|매장|카페/.test(q)
  // '제조업 시설자금 얼마까지 빌려' — 자금 이름을 모른다
  if (!out.length && much && /(?:시설|운전)\s*자금|융자|대출|빌리|빌려|정책\s*자금/.test(q) && !/은행|신용\s*대출|담보\s*대출|주택/.test(q)) {
    const line = (f: { name: string; who: string; limit: string }): string => `${f.name} — ${f.who} · ${f.limit}`
    out.push(...facts(small ? '소상공인 자금별 공고 한도(2027년)' : '중진공 자금별 공고 한도(2027년)', (small ? [SEMAS_FUNDS.growth, SEMAS_FUNDS.weak, SEMAS_FUNDS.hard, SEMAS_FUNDS.swap] : [KOSME_FUNDS.startup, KOSME_FUNDS.youth, KOSME_FUNDS.tech, KOSME_FUNDS.growth]).map(line).join(' / '), small ? SEMAS_DOC : KOSME_DOC, small ? SEMAS_SOURCE.checkedOn : KOSME_SOURCE.checkedOn))
  }
  if (much && !small && /중진공|정책\s*자금|(?:시설|운전)\s*자금|융자|빌/.test(q)) out.push(...facts('중진공 기업마다 모두 더한 한도', `${KOSME_TOTAL_LIMIT.base} · ${KOSME_TOTAL_LIMIT.local} · 여성기업 · 장애인기업 · 사회적경제기업처럼 우대 대상이면 ${KOSME_TOTAL_LIMIT.raised}`, KOSME_DOC, KOSME_SOURCE.checkedOn, undefined, 1))
  if (much && /소상공인|소진공/.test(q)) out.push(...facts('소상공인 정책자금 모두 더한 한도', SEMAS_TOTAL_LIMIT, SEMAS_DOC, SEMAS_SOURCE.checkedOn, undefined, 1))
  return out.slice(0, 4)
}

/** 사업 이름의 알맹이가 물은 말에 있나 — '초기창업패키지 · 혁신바우처' */
const bare = (t: string): string => t.replace(/\([^()]*\)/g, '').replace(/\s*(?:\d+차|사업|지원사업|프로젝트|프로그램)\s*$/g, '').replace(/\s/g, '')
/** 사람이 부르는 짧은 이름 → 표의 사업(여럿일 수 있다) */
const SEASON_CALL: readonly (readonly [RegExp, readonly string[]])[] = [
  [/수출\s*바우처/, ['export-voucher-trade', 'export-voucher-base']],
  [/스마트\s*공장/, ['smart-factory-together', 'automation']],
  [/로봇/, ['robot']],
  [/수출.{0,16}(?:지원|사업|도움)|(?:지원|사업).{0,10}수출/, ['export-growth-1', 'export-voucher-base']],
  [/(?:연구\s*과제|기술\s*개발|R\s*&\s*D).{0,10}(?:지원|사업|과제)/i, ['rnd-startup', 'rnd-promising']],
  [/해외\s*인증|인증\s*획득/, ['overseas-cert-1']],
  [/디딤돌|창업\s*성장\s*(?:기술)?/, ['rnd-startup']],
  [/재도전\s*성공/, ['startup-again']],
  [/스마트\s*상점/, ['micro-smart-shop']],
]
function seasonFacts(q: string): RuleFact[] {
  const flat = q.replace(/\s/g, '')
  const call = SEASON_CALL.filter(([re]) => re.test(q)).flatMap(([, keys]) => keys)
  return SEASON_PROGRAMS.filter((p) => call.includes(p.key) || p.find.test(q) || p.find.test(flat) || (bare(p.title).length >= 4 && flat.includes(bare(p.title))))
    .slice(0, 2)
    .flatMap((p) => facts(p.title, seasonLine(p), `공고 ${p.doc}`, SEASON_ON, undefined, 1))
}

/* ------------------------------------------------------------------ */
/* 세금 · 연구소                                                          */
/* ------------------------------------------------------------------ */

/** 계산 기준표(설정 › 계산 기준표와 같은 값) — 세무사 검토본 계산기에서 읽은 칸은 확인한 날을 적지 않는다 */
const sectionFacts = (id: string, name: string, pick: (label: string) => boolean, on = ''): RuleFact[] => {
  const s = lawBasis().find((x) => x.id === id)
  if (!s) return []
  const rows = s.rows.filter((r) => pick(r.label)).map((r) => `${r.label} ${r.value}`)
  return rows.length ? facts(name, rows.join(' / '), s.basis.replace(/^세무사 검토본 계산기 그대로 — /, '세무사 검토를 마친 계산기 · '), on, undefined, 3) : []
}
const LAB_BASE: Parameters<typeof requiredForLab>[0] = { companySize: '소기업', isVenture: false, isResearcherFounded: false, businessMonths: 60, becameMediumWithinYear: false, isOverseasLab: false }
const labNeed = (x: Partial<typeof LAB_BASE>): number => requiredForLab({ ...LAB_BASE, ...x })
const labText = (): string =>
  `기업부설연구소 연구전담요원 최소 인원 — 소기업 ${labNeed({})}명(창업 3년 안 ${labNeed({ businessMonths: 24 })}명) · 중기업 ${labNeed({ companySize: '중기업' })}명(소기업에서 바뀐 지 1년 안 ${labNeed({ companySize: '중기업', becameMediumWithinYear: true })}명) · 중견기업 ${labNeed({ companySize: '중견기업' })}명 · 대기업 ${labNeed({ companySize: '대기업' })}명 · 벤처기업 ${labNeed({ companySize: '중기업', isVenture: true })}명 · 연구개발전담부서는 1명`

function filingFacts(q: string, today: string): RuleFact[] {
  const until = `${Number(today.slice(0, 4)) + 1}-${today.slice(5, 7)}`
  const corp = /법인|중간\s*예납/.test(q) || !/종합\s*소득|종소세|개인\s*사업/.test(q)
  const type = corp ? 'corporation' : 'individual'
  const main = filingDate(type, today)
  const rows = yearDatesOf({ type, companyName: '', industry: '', establishedAt: '', vatSeen: true, vatFreeSeen: false, settle: 12 }, today, until).filter((d) => d.office && d.date)
  const text = [{ title: main.name, date: main.date }, ...rows].sort((a, b) => a.date.localeCompare(b.date)).map((d) => `${d.title} ${Number(d.date.slice(0, 4))}년 ${Number(d.date.slice(5, 7))}월 ${Number(d.date.slice(8))}일`).join(' · ')
  return text ? facts(corp ? '법인(12월 결산) 신고일' : '개인사업자 신고일', `${text} — 마지막 날이 쉬는 날이면 다음 영업일`, '국세기본법 · 법인세법 · 소득세법 · 부가가치세법', NEWS_CHECKED_ON, undefined, 2) : []
}

/* ------------------------------------------------------------------ */
/* 표                                                                   */
/* ------------------------------------------------------------------ */

const MUCH = /얼마|몇\s*(?:%|퍼센트|프로|이야|이에요)|율|구간|최고|공제|세금/
const TOPICS: readonly Topic[] = [
  { re: any(SUBSIDY), pro: true, get: (q) => SUBSIDY.filter(([re]) => re.test(q)).slice(0, 2).flatMap(([, id]) => subsidyFacts(id)) },
  { re: /(?:권고\s*사직|감원|해고|구조\s*조정|내보낸|내보냈|자른|잘랐).{0,40}(?:지원금|장려금)|(?:지원금|장려금).{0,40}(?:권고\s*사직|감원|해고|내보)/, pro: true, get: layoffFacts },
  { re: any(STAFF_WORD), get: (q) => (STAFF_TALK.test(q) || STAFF_SURE.test(q) ? staffFacts(q) : []) },
  { re: any(KEEP_WORD), get: (q) => (KEEP_TALK.test(q) ? KEEP_WORD.filter(([re]) => re.test(q)).slice(0, 2).flatMap(([, k]) => facts(KEEP_RULES[k].label, keepRuleText(k), KEEP_RULES[k].law, KEEP_CHECKED_ON, KEEP_RULES[k].url || undefined, 1)) : []) },
  { re: /주주\s*총회|정기\s*총회|주총|소집\s*통지|중임|연임|(?:임원|이사|감사|등기).{0,10}(?:임기|보수|등기|변경)/, get: () => facts('정기 주주총회 · 임원 임기', AGM_FACTS, AGM_LAW, AGM_CHECKED_ON, 'https://www.law.go.kr/법령/상법') },
  { re: /자금|융자|대출|빌리|빌려|중진공|소진공/, pro: true, get: (q) => fundFacts(q) },
  { re: /연구\s*(?:소|전담|개발\s*전담)/, not: /세액\s*공제/, pro: true, get: (q) => (/몇\s*명|인원|요건|조건|기준|전담|설립|만들|세우|필요/.test(q) ? facts('기업부설연구소', labText(), '기업부설연구소 신고 업무편람(KOITA) · 2026.2.1 시행 법', '', undefined, 1) : []) },
  { re: /연구\s*(?:인력\s*)?개발비|연구.{0,8}(?:세액|세금)|R\s*&\s*D.{0,6}(?:세액|세금)/i, pro: true, get: () => sectionFacts('rnd', '연구개발비 세액공제(중소기업)', () => true, NEWS_CHECKED_ON) },
  { re: /창업.{0,30}(?:감면|세금|법인세|소득세|취득세)|감면.{0,14}창업/, pro: true, get: (q) => sectionFacts('startup', '창업중소기업 세액감면(5년)', (l) => (/지방세|취득세|재산세/.test(q) ? /취득세/.test(l) : /벤처/.test(q) ? /벤처|2026~|추계/.test(l) : /^2026|^2027|추계/.test(l)), NEWS_CHECKED_ON) },
  { re: /고용\s*(?:증대\s*)?(?:세액\s*공제|증대)|(?:사람|직원|고용|인원|채용).{0,12}(?:늘|뽑|채용).{0,20}(?:세금|세액|공제|깎)/, pro: true, get: () => sectionFacts('employ', '통합고용세액공제(중소기업 1명당 · 1 → 2 → 3년 차)', () => true, NEWS_CHECKED_ON) },
  { re: /인정\s*이자|가지급금.{0,12}(?:이자|%|율|퍼센트|프로)/, get: () => sectionFacts('loan', '가지급금', (l) => /인정이자/.test(l)) },
  { re: /비상장\s*주식|주식\s*(?:가치|평가|값)|우리\s*회사\s*주식/, get: (q) => (/평가|가치|계산|값|얼마|어떻게/.test(q) ? sectionFacts('loan', '비상장주식 평가', (l) => !/인정이자/.test(l)) : []) },
  { re: /증여|상속|물려|(?:아들|딸|자녀|자식|배우자|아내|남편|와이프|손주).{0,14}(?:주면|줄\s*때|주려|준다|주는|이체|보내)/, get: (q) => (MUCH.test(q) ? sectionFacts('inherit', '상속세 · 증여세', (l) => !/가업|자기주식|신고세액/.test(l)) : []) },
  { re: /소득세|종소세/, not: /감면|신고|언제|기한|중간\s*예납|퇴직/, get: (q) => (MUCH.test(q) ? sectionFacts('income', '소득세 기본세율', (l) => !/퇴직급여|Gross/.test(l)) : []) },
  { re: /법인세/, not: /감면|신고|언제|기한|중간\s*예납/, get: (q) => (MUCH.test(q) ? facts('법인세율', lawBasis().find((x) => x.id === 'corp')?.note?.split(' — ')[0] ?? '', '법인세법 제55조(법률 제21217호)', NEWS_CHECKED_ON, undefined, 1) : []) },
  { re: /(?:법인세|소득세|종소세|부가\s*(?:가치)?세).{0,18}(?:언제|며칠|기한|신고|마감|납부|내는\s*날)|중간\s*예납|(?:언제|며칠).{0,14}(?:법인세|소득세|부가\s*(?:가치)?세)/, not: /세금\s*계산서/, get: filingFacts },
  { re: /세금\s*계산서|계산서\s*(?:발행|끊)/, get: (q) => (/언제|며칠|기한|까지|늦|깜빡|다음\s*달|지났|못\s*(?:했|끊)|안\s*(?:했|끊)/.test(q) ? facts('세금계산서 발행 기한', INVOICE_FACT, INVOICE_LAW, INVOICE_CHECKED_ON, undefined, 1) : []) },
]

/** 다르게 부른 말 → 올해 바뀐 것 표가 아는 이름 */
const NEWS_CALL: readonly (readonly [RegExp, string])[] = [
  [/시급|알바비|아르바이트\s*(?:비|급여)|주휴/, '최저임금'],
  [/(?:외주|강사료|용역비?|디자이너|작가|개발자|사업\s*소득).{0,20}(?:떼|뗀|공제하|원천|세금|몇\s*(?:프로|%|퍼센트))/, '프리랜서'],
  [/육휴/, '육아휴직'],
  [/(?:수출|창업|제조|소상공인)?.{0,10}지원\s*(?:사업|금).{0,10}(?:뭐|무엇|어떤|언제|있어|있나|추천)/, '지원사업 언제'],
]

/** 물은 말에 맞는 확인한 기준 — basic 은 구독 고객 계정 */
export function factsAsked(text: string, today: string, opts: { basic?: boolean } = {}): RuleFact[] {
  const q = text.replace(/\s+/g, ' ')
  const out: RuleFact[] = []
  const add = (f: RuleFact) => {
    if (!out.some((o) => o.line === f.line)) out.push(f)
  }
  for (const t of TOPICS) if (t.re.test(q) && !t.not?.test(q) && !(t.pro && opts.basic)) for (const f of t.get(q, today)) add(f)
  if (!opts.basic) for (const f of seasonFacts(q)) add(f)
  const call = NEWS_CALL.filter(([re]) => re.test(q)).map(([, w]) => w)
  const news: NewsFact[] = newsAsked([q, ...call].join(' '), today)
  // '정책자금 1월에 언제 신청해' — 어느 기관인지 안 말했으면 두 기관의 접수일을 같이
  if (!news.length && /정책\s*자금/.test(q) && /언제|접수|신청|기간|날짜|일정|며칠/.test(q)) news.push(...newsAsked('중진공 소진공', today))
  for (const n of news.slice(0, 4)) add({ line: newsFactLines(n), source: newsSource(n), on: NEWS_CHECKED_ON })
  return out.slice(0, RULE_FACTS_MAX)
}

export interface RuleSource {
  name: string
  url?: string
  on?: string
}
/** 답 아래에 보일 문서 — 같은 문서는 한 번 */
export function ruleSources(list: readonly RuleFact[]): RuleSource[] {
  const out: RuleSource[] = []
  for (const f of list) if (!out.some((x) => x.name === f.source)) out.push({ name: f.source, ...(f.url ? { url: f.url } : {}), ...(f.on ? { on: f.on } : {}) })
  return out
}
