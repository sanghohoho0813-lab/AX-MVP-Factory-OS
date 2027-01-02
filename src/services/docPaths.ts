/**
 * D-1131 서류가 안 오는 곳 — 받는 길을 바꾼다.
 *
 * 고객에게 나가는 글의 대부분이 서류 독촉이었다. 대표님은 바쁘고, 부탁한 서류의 절반은 대표님이 아니라 세무사무소가 갖고 있거나 떼어 준다.
 *  - 세무사무소(노무사무소)가 떼어 줄 수 있는 서류는 대표님이 **그대로 전달할 글**을 같이 드린다.
 *  - 등기부처럼 법으로 누구나 뗄 수 있는 서류는 대표님께 부탁하지 않고 내가 뗀다(`SELF`).
 * 이름으로만 가린다(규칙 — AI 아님). 모르는 이름은 어느 쪽도 아니다. 세무사무소가 꼭 떼어 준다고 말하지 않는다('맡기셨으면').
 */

/** 세무사무소가 만들거나 떼어 줄 수 있는 것 — 지방세(위택스)는 뺀다 */
const TAX = /재무제표|재무상태표|손익계산서|결산서|부가(?:가치)?세|과세\s*표준|국세|^납세증명|법인세|세무\s*조정|종합\s*소득세|원천(?:징수|세)|세금계산서/
/** 직원 일(4대보험 · 급여)을 맡긴 곳 — 세무사무소일 때도 노무사무소일 때도 있다 */
const PAYROLL = /4대\s*(?:사회)?\s*보험|가입자\s*명부|피보험자|급여\s*대장|임금\s*대장/
const NOT_TAX = /지방세/

/** 법으로 누구나 뗄 수 있는 것 — 상업등기법 제15조 '누구든지 수수료를 내고 … 등기사항증명서의 발급을 신청할 수 있다'(읽은 날 2027-01-02) */
const SELF: readonly [RegExp, string][] = [[/법인\s*등기(?!.*인감)|법인등기부/, '인터넷등기소']]
/** 대표님께 부탁하지 않고 내가 뗄 수 있는 서류면 어디서 — 아니면 '' */
export const selfDocAt = (label: string): string => SELF.find(([re]) => re.test(label))?.[1] ?? ''
export const SELF_DOC_WHY = '법인 등기사항증명서는 수수료를 내면 누구나 뗄 수 있어요(상업등기법 제15조)'

export const taxOfficeDoc = (label: string): boolean => !NOT_TAX.test(label) && (TAX.test(label) || PAYROLL.test(label))

/** 고객이 사무소에 그대로 보낼 글(앞에 빈 줄 하나) — 해당하는 서류가 없으면 [] */
export function taxOfficeLines(company: string, labels: readonly string[]): string[] {
  const list = [...new Set(labels.filter(taxOfficeDoc))]
  if (!list.length) return []
  const pay = list.some((l) => PAYROLL.test(l))
  const tax = list.some((l) => !PAYROLL.test(l))
  const office = pay && tax ? '세무사무소나 노무사무소' : pay ? '노무사무소나 세무사무소' : '세무사무소'
  const name = company.trim()
  return [
    '',
    `${office}에 맡기신 서류는 아래 글을 그대로 보내 부탁하셔도 됩니다.`,
    '',
    `[${pay && !tax ? '사무소' : '세무사무소'}에 보내실 글]`,
    `안녕하세요${name ? `, ${name}입니다` : ''}. 아래 서류를 파일로 부탁드립니다.`,
    ...list.map((l) => `· ${l}`),
  ]
}

/** 부탁하는 글의 끝인사 앞에 사무소에 보낼 글을 넣는다 — 이미 있으면 그대로 · 해당하는 서류가 없으면 그대로 */
export function withTaxOffice(text: string, company: string, labels: readonly string[]): string {
  const add = taxOfficeLines(company, labels)
  if (!add.length || /에 보내실 글\]/.test(text)) return text
  const body = text.replace(/\s+$/, '').split('\n')
  const last = body.length - 1
  if (last >= 2 && /감사합니다\.?\s*$/.test(body[last]) && !body[last - 1].trim()) return [...body.slice(0, last - 1), ...add, '', body[last]].join('\n')
  return [...body, ...add].join('\n')
}

/** 부탁하는 글에서 몇 줄을 뺀다(내가 직접 뗄 서류) — 번호를 다시 매기고 '아래 3가지' 의 수도 맞춘다. 다 빠지면 그대로 */
export function withoutAsked(text: string, labels: readonly string[]): string {
  if (!labels.length) return text
  const lines = text.split('\n')
  const item = /^(\s*)\d+\.\s+(.+?)\s*$/
  const nameOf = (raw: string) => raw.replace(/\s*\(기존 서류는[^)]*\)\s*$/, '').replace(/\s+—\s.*$/, '').trim()
  const all = lines.filter((l) => item.test(l)).length
  const out: string[] = []
  let n = 0
  let skip = false
  for (const line of lines) {
    const m = item.exec(line)
    if (m) {
      skip = labels.includes(nameOf(m[2]))
      if (skip) continue
      n += 1
      out.push(`${m[1]}${n}. ${m[2]}`)
      continue
    }
    // 뺀 줄 바로 밑의 '- 어디서' 도 같이
    if (skip && /^\s+-\s/.test(line)) continue
    skip = false
    out.push(line)
  }
  return n === 0 || n === all ? text : out.join('\n').replace(new RegExp(`${all}가지`, 'g'), `${n}가지`)
}
