/**
 * D-1097 대표님이 쓰신 글의 회사 숫자 읽기 — 우리 기록과 견줄 것만(매출 · 직원 수 · 설립한 해).
 *
 * 해마다 적은 매출("2024년 41억, 2025년 52억" · "41억원(2024년), 52억원(2025년)" · "매출액(백만원): 2024년 4,100 2025년 5,200")은
 * 모두 (해, 금액) 짝으로 읽어 **기록에 있는 그 해의 것만** 견준다 — 지난해 것과 올해 것을 맞대지 않는다.
 * 고객사 · 경쟁사 · 제품 하나 · 월 · 수출의 금액은 우리 회사 매출이 아니다. 헷갈리면 짚지 않는다(틀리게 짚으면 그 글이 대표님께 간다).
 */
import type { ClientOpsRecord } from '../../types/clientOps'
import { josa } from '../../lib/josa'
import { formatKrwCompact } from '../../lib/format'
import { readFact, usableFactValue } from '../customerFacts'

export interface NumberFinding {
  kind: 'number'
  text: string
  say: string
}

const UNIT: Record<string, number> = { 억: 1e8, 천만: 1e7, 백만: 1e6, 만: 1e4, 천: 1e3 }
const num = (v: string): number => Number(v.replace(/,/g, ''))

/** 글 안의 금액 — 자리와 원 단위 값. '원' 도 단위도 없는 숫자는 금액이 아니다 */
function moniesIn(s: string): { at: number; end: number; won: number }[] {
  const out: { at: number; end: number; won: number }[] = []
  const re = /(\d[\d,]*(?:\.\d+)?)\s*(?:(억|천만|백만|만)(?:\s*(\d[\d,]*(?:\.\d+)?)\s*(천만|백만|만|천)?(?=\s*원|\s|[,.)]|$))?\s*원?|(천)\s*원|원)/g
  for (const m of s.matchAll(re)) {
    const big = m[2] ?? m[5]
    let won = num(m[1]) * (big ? UNIT[big] : 1)
    // '52억 3천만원' · '52억 3,000만원' · '52억 3천'
    if (m[2] === '억' && m[3]) won += num(m[3]) * (m[4] ? UNIT[m[4] === '천' ? '천만' : m[4]] : 0)
    if (!Number.isFinite(won) || won < 1e6) continue
    out.push({ at: m.index, end: m.index + m[0].length, won })
  }
  return out
}

/** '매출액(백만원): 2023년 3,100' — 머리에 적힌 단위로 읽는 표 줄 */
const HEAD_UNIT = /\(\s*(?:단위\s*[:：]?\s*)?(억|백만|천|만)\s*원?\s*\)/
function tableIn(s: string, unit: number): { at: number; end: number; won: number }[] {
  return [...s.matchAll(/(?:^|[^\d,.])(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)(?![\d,]*\s*(?:년|%|명|개|월|일))/g)]
    .map((m) => ({ at: m.index + m[0].length - m[1].length, end: m.index + m[0].length, won: num(m[1]) * unit }))
    .filter((x) => x.won > 0 && !/^20\d{2}$/.test(s.slice(x.at, x.end)))
}

/** 우리 회사 이야기가 아닌 문장 — 다른 회사가 임자인 말만('경쟁 제품보다 3배 빠르고' 는 우리 이야기다) */
const OTHERS = /(?:고객사|거래처|납품처|매입처|협력사|경쟁(?:사|업체|\s*회사)|타사|[A-Z]\s?사|상사|대기업|업계|모기업|원청|동종\s*업체|선도\s*(?:기업|업체)|글로벌\s*기업)(?:들)?(?:인\s+\S+)?(?:의|는|은|이|가)(?:\s|$)|시장\s*규모|(?:이전|전|다니던)\s*(?:직장|회사)|첫\s*(?:회사|사업|창업)|폐업/
/** 회사 전체의 한 해 매출이 아닌 것 */
/** '매출' 바로 뒤가 이런 말이면 매출이 아니다 — 매출원가 · 매출채권 · 매출총이익 · '매출 중 30억원은' */
const NOT_SALES = /^\s*(?:세금\s*계산서|계산서|전표|장부|증빙|입금|의\s|에서\s|원가|채권|채무|총?\s*이익|손실|손해|처|비중|비율|할인|누락|감소|증가|(?:중|가운데)(?:에서?|의)?\s)/
/** '연매출 3억원 이하 소상공인을 대상으로' — 대상을 가르는 금액 */
const BAND = /^\s*(?:대|규모)?(?:의)?\s*(?:중소|중견|대)?\s*(?:기업|회사|업체|공장|그룹)(?:에서|에\s)|^\s*(?:이하|미만|초과|이상(?:인|의|되는)?\s*(?:기업|업체|소상공인|회사|사업자|고객|점포|매장|법인))/
const PART = /제품|서비스|품목|모델|온라인|오프라인|수출|해외|내수|지점|매장|점포|도매|소매|월\s*(?:평균|매출)?|분기|반기|누적|건당|인당|(?:^|\s)(?:목표|예상|추정|신규|추가)|첫\s*해|창업\s*당시|(?:이|본|해당|그)\s*(?:기술|사업|과제|계약|프로젝트|장비|제품)(?:으로|로|에서)|(?:으로|에서)\s*(?:발생|생긴|얻은)/
/** 바로 앞에 붙었을 때만 일부 매출인 말 — '공공기관 납품으로 2025년 매출 30억원' 은 회사 전체 이야기다 */
const PART_NEXT = /(?:서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충[청북남]|전[라북남]|경[상북남]|제주|수도권|지방|지역|국내|공공|민간|관급(?:\s*공사)?|상위\s*\d*\s*(?:개|곳|위)?\s*\S{0,6})(?:[도시북남]|특별자치[도시])?(?:\s*(?:부문|시장|분야|쪽))?(?:의|에서의?)?\s*(?:20\d{2}\s*년(?:도)?(?:의)?\s*)?$/
const LATER = /^\s*(?:을|를|이|가|은|는|으로|로|까지|이상|의)?\s*(?:목표|예상|기대|전망|계획|예정|달성\s*(?:할|하겠|목표|예정|계획|하고자)|추가|증가|감소|늘|줄|상승|성장|돌파\s*(?:할|목표|예정))/
const OURS = /^(?:당사|저희|우리|회사|자사|본사|총|연|전체)$/
/** '현대차 매출 · 정비 매출 · 지역 내 매출' — 매출 바로 앞에 다른 이름이 붙으면 회사 전체 매출이 아니다. 때를 이르는 말 · 조사로 끝난 말은 빼고 본다 */
const WHEN = /^(?:20\d{2}|\d{1,2}월?|년|년도|년도?[에의]?|연간|연|총|전체|지난해|작년|전년|전년도|올해|금년|당해|최근|결산|기준|귀속|회계연도|확정|말|현재|이후|당사|저희|우리|회사|자사|본사|-|·|[:：])$/
const PARTICLE = /(?:은|는|이|가|을|를|의|에|로|와|과|도|해|하여|아|어|서|며|고|면|인|한|된|할|던|져|쳐|켜|려|[.)\]:：])$/
function namedPart(lead: string): boolean {
  const words = lead.replace(/20\d{2}\s*년(?:도)?(?:에는|에|의|도|은|는)?/g, ' ').trim().split(/\s+/).filter(Boolean)
  const w = words.at(-1) ?? ''
  return !!w && !WHEN.test(w) && !PARTICLE.test(w) && /[가-힣A-Za-z]/.test(w)
}
/** 앞으로의 이야기 — '매출 100억원 기업으로 성장하겠습니다' */
const FUTURE = /하겠|되겠|키우|만들겠|계획|목표|예정|전망|도약|향후|앞으로|\d\s*년\s*(?:뒤|후|안에)/

const YEAR = /(20\d{2})\s*(?:년(?:도)?|\)|\s|$|[:：])/g

/** 문장 하나에서 (해, 금액) — 우리 회사의 한 해 매출만 */
function salesIn(s: string): { year: string; won: number }[] {
  const out: { year: string; won: number }[] = []
  const heads = [...s.matchAll(/매출(?:액)?/g)]
  heads.forEach((h, i) => {
    // 바로 앞 마디부터만 — '경쟁 제품보다 3배 빠르고 2025년 매출은' 의 '제품' 은 매출 이야기가 아니다
    const before = s.slice(0, h.index)
    const joints = [...before.matchAll(/,|(?:고|며|지만|는데|면서)\s/g)]
    const last = joints.at(-1)
    const cut = Math.max(last ? last.index + last[0].length - 1 : -1, i ? heads[i - 1].index + heads[i - 1][0].length - 1 : -1)
    const lead = s.slice(cut + 1, h.index)
    // '2026년에는 45억원의 매출을 올렸습니다' — 금액이 매출 앞에
    const front = moniesIn(lead).at(-1)
    if (front && /^\s*(?:의|규모의)?\s*(?:연\s*|총\s*)?$/.test(lead.slice(front.end))) {
      const head = lead.slice(0, front.at)
      if (!PART.test(head) && !namedPart(head) && !PART_NEXT.test(head) && !FUTURE.test(s.slice(h.index))) out.push({ year: [...head.matchAll(YEAR)].at(-1)?.[1] ?? '', won: front.won })
      return
    }
    const owner = /([가-힣A-Za-z0-9]+)의\s*(?:20\d{2}\s*년(?:도)?\s*)?(?:총\s*|연\s*|전체\s*)?$/.exec(lead)?.[1] ?? ''
    if (PART.test(lead) || PART_NEXT.test(lead) || (owner && !OURS.test(owner)) || namedPart(lead)) return
    const seg = s.slice(h.index + h[0].length, heads[i + 1]?.index ?? s.length)
    if (NOT_SALES.test(seg)) return
    const unit = HEAD_UNIT.exec(seg.slice(0, 20))
    const body = unit ? seg.slice(0, unit.index) + ' '.repeat(unit[0].length) + seg.slice(unit.index + unit[0].length) : seg
    const money = unit ? tableIn(body, UNIT[unit[1]]) : moniesIn(body)
    if (!money.length) return
    const years = [...body.matchAll(YEAR)].map((m) => ({ at: m.index, year: m[1] }))
    // '41억원(2024년), 52억원(2025년)' — 해가 금액 뒤 괄호에
    const after = /^\s*\(\s*(20\d{2})/
    const back = money.some((m) => after.test(body.slice(m.end)))
    let year = /(20\d{2})\s*년(?:도)?(?:에는|에|의|도|은|는)?\s*(?:기준\s*)?(?:당사|저희|우리|회사)?(?:의|는|은)?\s*(?:총|연|전체)?\s*$/.exec(lead)?.[1] ?? ''
    let from = 0
    let first = true
    for (const m of money) {
      const between = body.slice(from, m.at)
      if (back) year = after.exec(body.slice(m.end))?.[1] ?? ''
      else {
        const near = years.filter((y) => y.at >= from && y.at < m.at).pop()
        if (near) year = near.year
        else if (!first) year = ''
      }
      const skip = PART.test(between) || PART_NEXT.test(between) || LATER.test(body.slice(m.end)) || FUTURE.test(/^[^,]*?(?=,|으?며\s|이?고\s|지만|$)/.exec(body.slice(m.end))?.[0] ?? '') || BAND.test(body.slice(m.end)) || /대비|보다/.test(between.replace(/(?:대비|보다)\s*(?:약\s*)?[\d.]+\s*%\s*(?:이상\s*)?(?:늘어난|증가한|성장한|커진|줄어든|감소한)\s*$/, '')) || (!first && !year)
      if (!skip) out.push({ year, won: m.won })
      from = m.end
      first = false
      if (!back) year = ''
    }
  })
  return out
}

/** 줄 · 문장으로 — 표의 단위가 윗줄에만 있으면 아랫줄 머리로 내려 준다 */
function linesOf(text: string): string[] {
  let unit = ''
  const out: string[] = []
  for (const raw of text.split(/\n+/)) {
    const s = raw.replace(/\s+/g, ' ').trim()
    if (!s) continue
    const u = /^\(?\s*단위\s*[:：]?\s*(억|백만|천|만)\s*원\s*\)?$/.exec(s)
    if (u) {
      unit = u[1]
      continue
    }
    out.push(...(unit && /^매출(?:액)?\s/.test(s) && !HEAD_UNIT.test(s) ? [s.replace(/^매출(?:액)?/, (w) => `${w}(${unit}원)`)] : s.replace(/([다요음임])\.\s*/g, '$1\n').split(/\n|[!?]\s+/)))
  }
  return out.filter((s) => s.trim())
}

const WHO = '임직원|상시\\s*근로자|근로자|직원|종업원'
/** '직원 15명 · 직원 수: 15명 · 직원 수는 2026년 말 기준 15명' */
const STAFF = new RegExp(`(?<who>${WHO})(?<count>\\s*수)?(?:는|은|이|가)?\\s*[:：]?\\s*(?:(?<y>20\\d{2})\\s*년\\s*(?:\\d{1,2}\\s*월)?\\s*(?:말)?\\s*(?:기준|현재)?(?:으로)?\\s*)?(?<all>현재|총|약|모두|대표(?:자|님)?\\s*(?:포함|제외))?\\s*(?<n>\\d{1,4})\\s*명`, 'g')
/** '15명의 직원이 근무' */
const STAFF_OF = new RegExp(`(?<all>총|전체|모두|현재)?\\s*(?<!\\d)(?<n>\\d{1,4})\\s*명의\\s*(?<who>${WHO})`, 'g')
const TEAM = /(?:팀|부|부서|직|파트|라인|공정|생산|개발|영업|관리|사무|현장|물류|기술|디자인|품질|담당|전담|해당|여성|남성|고령|시간제|마다|사업장\s*내|공장\s*내|가입|(?<!(?:당사|회사|저희|우리)(?=에))(?:에는|에서는?|에))\s*$/

/**
 * 회사 전체의 지금 직원 수를 말한 것인가 — '몇 명이 근무한다 · 몇 명을 고용하고 있다 · 몇 명인 회사' 처럼 전체를 말하는 꼴일 때만.
 * '당사 직원 3명이 특허를 출원 · 직원 3명을 품질검사에 투입 · 직원 5명을 보유한 협력사와 · 3명으로 시작해' 는 전체가 아니다. 헷갈리면 짚지 않는다.
 */
function wholeStaff(s: string, m: RegExpMatchArray): boolean {
  const at = m.index ?? 0
  const g = m.groups ?? {}
  const near = s.slice(Math.max(0, at - 14), at)
  const tail = s.slice(at + m[0].length).replace(/^\s*\([^)]*\)/, '').slice(0, 30)
  if (!Number(g.n) || TEAM.test(near)) return false
  // 새로 뽑을 사람 · 뽑겠다는 목표는 지금 직원 수가 아니다
  if (/신규|추가|새로|더\s|목표|외국인|청년|연구/.test(near) || /^[^,]{0,14}(?:추가|신규|더\s|채용|충원|고용\s*(?:할|예정|계획|창출)|뽑|늘|목표|까지|확대|증원)/.test(tail)) return false
  const clause = s.slice(0, at).split(/,|(?:으며|이며|하며|하고|있고|지만|는데|면서)\s/).at(-1)! + (/^.*?(?=,|(?:으며|이며|하며|하고|있고|지만|는데|면서)\s|$)/.exec(s.slice(at))?.[0] ?? '')
  if (FUTURE.test(clause)) return false
  if (/투입|파견|전환|출원|담당|맡|배치|수료|취득|이수|출장|하루/.test(tail.slice(0, 18))) return false
  // '자동화하면 2명으로 운영할 수 있습니다' — 그렇게 되면 · 다니던 회사 이야기 · 과제에 들어가는 사람
  if (/(?:하|되|이|으|라)면(?:\s|,|$)|수\s*있/.test(clause) || /^\s*(?:규모의?\s*)?(?:\S{1,4}\s)?(?:회사|기업|업체|공장|직장|곳)에서/.test(tail) || /(?:참여|수행|투입|과제)\s*(?:인력|인원)?\s*[:：]?\s*$/.test(near)) return false
  const stays = /^\s*(?:이|은)?\s*(?:함께\s*)?(?:함께\s*하|근무|일하|일합|일해|재직|있습|있고|있으며)/.test(tail) && !/^\s*(?:이|은)?\s*(?:함께\s*)?(?:(?:근무|일|재직)하는\s+(?!회사|기업|업체|중소|곳)|(?:근무|일)할)/.test(tail)
  const says = /^\s*$|^\s*[.,]|^\s*(?:입니다|이다|이며|이고|이에요|규모|으로\s*(?:구성|이루|운영)|과\s*함께|이\s*(?:한마음|모두|전원))/.test(tail)
  const firm = /^\s*(?:인|의)\s*(?:중?소?|강소|제조|전문\s*)(?:기업|회사|업체)/.test(tail)
  const keeps = /^\s*(?:을|를)?\s*(?:보유|고용)\s*(?:하고\s*있|중(?:이|\s|$|\.)|하며|(?:한|하는)\s*(?:\S{1,4}\s)?\S{0,4}(?:기업|회사|업체)(?:입니다|이다|으로서|로서|이며|이에요))/.test(tail)
  if (g.count || stays || says || firm || keeps) return true
  // '전 직원 15명이 참여 · 총 15명의 직원이' — 전체라고 적었다('현재 직원 3명이 손으로 검사합니다' 는 그 일을 하는 사람이다)
  return /(?:총|전체|(?:^|\s)전)\s*$/.test(near) || /총|모두|전체|대표/.test(g.all ?? '')
}

/** 글의 회사 숫자가 기록과 다른가 — 같은 해(또는 해를 안 적은) 숫자만 · 5% 안은 같은 것으로 */
export function numberFindings(text: string, record: ClientOpsRecord): NumberFinding[] {
  const out: NumberFinding[] = []
  const push = (label: string, said: string, ours: string) => {
    const t = `${josa(label, '이/가')} 글에는 ${said}, %에는 ${ours}`
    if (out.some((x) => x.text.startsWith(t.replace('%', '우리 기록')))) return
    out.push({ kind: 'number', text: `${t.replace('%', '우리 기록')}이에요 — 어느 쪽이 맞는지 봐 주세요`, say: `${t.replace('%', '저희가 받은 자료')}으로 되어 있습니다. 어느 쪽이 맞는지 확인 부탁드립니다.` })
  }
  const lines = linesOf(text).filter((s) => !OTHERS.test(s))
  const held = (key: 'revenue' | 'employeeCount'): { n: number; asOf: string } | null => {
    const f = readFact(record, key)
    if (!f || f.status === 'missing' || f.status === 'estimated') return null
    const n = Number(f.value.replace(/[^\d.-]/g, '')) || 0
    return n ? { n, asOf: (record.factMeta?.[key]?.asOf ?? '').slice(0, 4) } : null
  }

  const rev = held('revenue')
  if (rev) {
    const said = lines.flatMap(salesIn)
    const same = said.filter((x) => (rev.asOf ? x.year === rev.asOf || !x.year : said.length === 1))
    for (const x of same.filter((y) => Math.abs(y.won - rev.n) > rev.n * 0.05)) push('매출', `${formatKrwCompact(x.won)}${x.year ? `(${x.year}년)` : ''}`, `${formatKrwCompact(rev.n)}${rev.asOf ? `(${rev.asOf}년)` : ''}`)
  }
  const staff = held('employeeCount')
  for (const s of staff ? lines : []) {
    const m = [...s.matchAll(STAFF), ...s.matchAll(STAFF_OF)].find((x) => wholeStaff(s, x))
    if (!m || !staff) continue
    const a = Number(m.groups?.n)
    const near = s.slice(Math.max(0, m.index - 14), m.index)
    const year = m.groups?.y ?? /(20\d{2})\s*년/.exec(near)?.[1] ?? ''
    // '임직원' 은 대표님까지 센 수일 수 있다 — 한 명 차이는 짚지 않는다
    if (a === staff.n || (a === staff.n + 1 && /임직원|포함/.test(s)) || (year && staff.asOf && year !== staff.asOf)) continue
    push('직원 수', `${a}명`, `${staff.n}명${staff.asOf ? `(${staff.asOf}년)` : ''}`)
  }

  const est = usableFactValue(record, 'establishedAt')
  if (est) {
    for (const s of lines) {
      const m = /(20\d{2}|19\d{2})\s*년(?:\s*\d{1,2}\s*월)?(?:\s*\d{1,2}\s*일)?\s*(?:에\s*)?(?:법인(?:을|으로)?\s*)?(?:설립|창업|개업|창립)(?=\s*(?:을\s*(?!준비|위|계획)|으로\s|하|되|됐|했|한\s|된\s|이후|이래|후\s|후$|후,|뒤|일\s|이며|이고|,|\.|\)|·|$))/.exec(s)
      // '2012년에 설립한 미래상사에서' — 다른 회사 이야기
      if (!m || /^\s*(?:한|된)\s+(?!이후|뒤|후|지\s|회사|당사|저희|우리|이래|기업)/.test(s.slice(m.index + m[0].length)) || /일했|근무|재직|다니/.test(s)) continue
      if (m[1] !== est.slice(0, 4)) out.push({ kind: 'number', text: `설립한 해가 글에는 ${m[1]}년, 우리 기록에는 ${est.slice(0, 4)}년이에요 — 등기부 · 사업자등록증으로 확인해 주세요`, say: `설립한 해가 글에는 ${m[1]}년, 저희가 받은 자료에는 ${est.slice(0, 4)}년으로 되어 있습니다. 확인 부탁드립니다.` })
      break
    }
  }
  return out
}
