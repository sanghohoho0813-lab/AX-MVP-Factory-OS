/**
 * D-1019 말로 매달 받는 돈 넣기 — "한솔테크 자문료 매달 25일 30만 원 받기로 했어" · "미래상사 기장료 매달 말일에 15만 원 넣어 줘".
 *
 * 업체 한 곳 + 자문 · 기장 같은 이름 + '매달' + 금액이 다 있을 때만. 달마다 줄이 생기는 일이라 시킨 말이어도 늘 한 번 누르게 한다.
 * 내가 내는 돈('기장료 매달 10만 원 나가') · 묻는 말 · 이미 받았다는 말은 여기 일이 아니다.
 * 이 파일은 말 읽기만 — 무엇을 저장할지는 clientEditResult monthlyOutcome.
 */
import { findClients, type NamedClient } from '../homeAsk/homeAsk'
import { dropLeadFiller } from '../homeAsk/todoCommand'
import { askish, negated } from './spoken'
import { EVERY_WORD, type Every } from '../feeEvery'
import type { ClientEditCommand } from './clientEdit'

const NAME = /(자문|고문|기장|사후\s*관리|관리|(?:세무\s*)?조정|유지\s*보수|컨설팅|노무|세무)\s*(료|비|수수료|계약)?(?=\s|은|는|이|을|를|$)/
// '월 30만 원' 은 매달 · '1월 25일 · 3월 5일' 은 하루짜리 날짜다
const EVERY = /(매달|매월|다달이|(?<![\d두세네석넉]\s*)달마다|한\s*달에|(?<!\d\s*)월\s*(?=\d[\d,.]*\s*(?:천|백|만|원)))/
const WON = /(\d[\d,]*(?:\.\d+)?)\s*(천\s*만|백\s*만|만)(?:\s*(\d[\d,]*)\s*(천(?=\s*원|\s|$)|(?=\s*원)))?\s*원?|(\d{1,3}(?:,\d{3})+|\d{5,})\s*원/
const DAY = /(말일|월말|(\d{1,2})\s*일)(?!\s*(?:동안|간|치))/
const SAY = /(받기로|받을\s*거|받을\s*예정|받는다|받아야|들어와|들어오기로|주기로|준대|준다고|주신대|주신다고|넣어|등록|추가|적어|걸어|계약\s*(?:했|됐)|하기로\s*(?:했|함))/
const NOT = /(\?|얼마|언제|몇\s*(?:명|곳|건)|뭐야|받았|들어왔|입금\s*(?:됐|했|처리)|나가|나간|내야|내기로|낸다|냈|지출|비용으로|결제|구독|해지|그만|끝났|올려|올리|인상|바꿔|고쳐|변경|기억|메모|할\s*일|일정에|알려\s*줘|청구|발행|보내|확인|견적|제안)/
/** D-1122 매달이 아니라 석 달 · 반년 · 한 해에 한 번 */
const EVERY_N: readonly [Every, RegExp][] = [
  [3, /(?:석\s*달|(?:세|3)\s*달|(?<!\d)3\s*개월|분기)\s*(?:마다|별로|에\s*(?:한\s*번|1\s*[번회]))|매\s*분기(?:에|마다)?/],
  [6, /(?:반년|(?<!\d)6\s*(?:개월|달)|여섯\s*달|반기)\s*(?:마다|별로|에\s*(?:한\s*번|1\s*[번회]))|매\s*반기(?:에|마다)?/],
  [12, /(?:해|(?<!\d)(?:1|일)\s*년|12\s*(?:개월|달)|열두\s*달)\s*마다|매년|매해|(?:1|일)\s*년에\s*(?:한\s*번|1\s*[번회])|연\s*1\s*회/],
]
/** 없는 간격 — 두 달마다 · 4개월마다 */
const ODD_GAP = /(?:(?<!\d)[2457-9]|1[013-9]|두|네|넉|다섯)\s*(?:달|개월)\s*(?:마다|에\s*한\s*번)|격월/
/** 하나로 읽을 수 없는 말 — 해마다 · 분기 · 두 달에 한 번 · 몇 달 뒤 · 다른 해 · 이미 받은 다른 돈 */
const MIXED = /(연\s*\d|연간|년에|1\s*년\s*치|분기|반기|격월|(?:두|세|네|석|넉|[2-9]|1\d)\s*달\s*(?:에|마다|걸러)|개월\s*(?:에|마다)|뒤\s*(?:부터|에)|후\s*(?:부터|에)|내년|작년|올해|계약금|착수금|선금|잔금|중도금|성공\s*보수|받고)/
const MONTHS = /(?:(\d{1,2})\s*개월|([일이]|\d)\s*년|반년|(\d{1,2})\s*(?:번|회)(?!\s*째))\s*(?:동안|간|치|만|계약)?/
const FROM = /(?:(\d{1,2})\s*월(?:\s*달)?|(다음\s*달|담달)|(이번\s*달))\s*(?:(\d{1,2})\s*일\s*)?부터/
const UNTIL = /(\d{1,2})\s*월(?:\s*말|\s*\d{1,2}\s*일)?\s*까지/

/** 석 달 · 반년 · 한 해에 한 번 — '3월 31일' 처럼 처음 받는 달까지 말하기도 한다. 몇 번 · 언제까지는 읽지 않는다(돈 탭에서 고친다) */
const FIRST_DAY = /(1[0-2]|0?[1-9])\s*월\s*(?:(말일|말)|(\d{1,2})\s*일)?(?:\s*(?:부터|에))?|(다음\s*달|담달|이번\s*달)\s*(?:(말일|말)|(\d{1,2})\s*일)?\s*부터/
function longFee(rest: string, every: Every, clientId: string, who: string): ClientEditCommand | null {
  if (MIXED.test(rest) || UNTIL.test(rest) || MONTHS.test(rest)) return null
  const at = FIRST_DAY.exec(rest)
  const body = at ? rest.replace(FIRST_DAY, ' ') : rest
  if (/\d{1,2}\s*월/.test(body) || [...body.matchAll(new RegExp(WON.source, 'g'))].length !== 1) return null
  const nm = NAME.exec(body)
  const amount = monthlyWon(body)
  if (!nm || !(amount >= 10_000)) return null
  const d = DAY.exec(body.replace(WON, ' '))
  // '3월 25일부터 … 25일에' 처럼 날을 두 번 말했으면 어느 쪽인지 모른다
  const first = at ? (at[2] || at[5] ? 31 : Number(at[3] ?? at[6] ?? 0)) : 0
  const later = !d ? 0 : d[2] ? Number(d[2]) : 31
  if (first && later && first !== later) return null
  const day = first || later || null
  if (day !== null && (day < 1 || day > 31)) return null
  // 처음 받는 달을 모르면 지어내지 않는다 — 몇 월 며칠인지 되묻는다
  const known = at ? day : null
  const from = !at ? undefined : at[1] ? Number(at[1]) : /이번/.test(at[4]) ? ('this' as const) : ('next' as const)
  return { clientId, field: 'monthlyFee', value: nameOf(nm), heard: `${who} ${EVERY_WORD[every]} 받는 돈 넣기`, monthly: { name: nameOf(nm), amount, day: known, every, ...(from ? { from } : {}) }, ask: true }
}
function nameOf(nm: RegExpExecArray): string {
  const word = nm[1].replace(/\s+/g, '')
  return /료|비|수수료/.test(nm[2] ?? '') ? `${word}${nm[2]}` : ({ 자문: '자문료', 고문: '고문료', 기장: '기장료', 관리: '관리 수수료', 사후관리: '사후관리비', 조정: '조정료', 세무조정: '세무조정료' }[word] ?? `${word} 비용`)
}

/** 30만 · 1백만 · 150,000원 → 원. 못 읽으면 0 */
export function monthlyWon(text: string): number {
  const m = WON.exec(text)
  if (!m) return 0
  if (m[5]) return Number(m[5].replace(/,/g, ''))
  const unit = /천/.test(m[2]) ? 10_000_000 : /백/.test(m[2]) ? 1_000_000 : 10_000
  const rest = m[3] ? Number(m[3].replace(/,/g, '')) * (m[4] ? 1000 : 1) : 0
  return Math.round(Number(m[1].replace(/,/g, '')) * unit) + rest
}

export function monthlyFeeCommand(text: string, clients: readonly NamedClient[] = [], aliases: Readonly<Record<string, string>> = {}): ClientEditCommand | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  // '두 달마다 · 3개월마다' 처럼 간격을 말했는데 못 읽으면 매달로 넣지 않는다
  if (t.length < 10 || t.length > 80 || !(EVERY.test(t) || ODD_GAP.test(t) || EVERY_N.some(([, re]) => re.test(t))) || !SAY.test(t) || NOT.test(t) || negated(t) || askish(t)) return null
  const ids = findClients(t, clients, aliases)
  if (ids.length !== 1) return null
  const who = clients.find((c) => c.id === ids[0])?.companyName ?? '업체'
  // 이름은 업체 이름을 뺀 글에서 찾는다('한빛세무법인' 의 '세무' 를 이름으로 읽지 않게)
  const bare = who.replace(/\(주\)|주식회사|㈜/g, '').trim()
  const said = t.replace(who, ' ').replace(bare, ' ')
  // 없는 간격('두 달마다 · 4개월마다')이거나 '월 30만 원씩 석 달마다' 처럼 한 번에 얼마인지 모르면 — 짐작해 넣지 않고 다시 말해 달라고 한다
  const again = { clientId: ids[0], field: 'monthlyFee' as const, value: '', heard: `${who} 되풀이해 받는 돈 넣기`, ask: true as const }
  if (NAME.test(said) && !EVERY_N.some(([, re]) => re.test(said)) && ODD_GAP.test(said)) return { ...again, unclear: 'gap' }
  const kinds = EVERY_N.filter(([, re]) => re.test(said))
  // '매달' 과 '분기마다' 를 같이 말했으면 무엇이 맞는지 모른다
  if (kinds.length === 1 && /(?<!\d\s*)월\s*\d/.test(said.replace(kinds[0][1], ' ')) && NAME.test(said)) return { ...again, unclear: 'amount' }
  if (kinds.length > 1 || (kinds.length === 1 && new RegExp(EVERY.source).test(said.replace(kinds[0][1], ' ')))) return null
  const every: Every = kinds[0]?.[0] ?? 1
  if (every > 1) return longFee(said.replace(kinds[0][1], ' '), every, ids[0], who)
  const rest = said
  if (MIXED.test(rest)) return null
  // 언제부터 · 언제까지를 먼저 떼어 낸다 — 거기 적힌 날을 매달 받는 날로 읽지 않게
  const from = FROM.exec(rest)
  const until = UNTIL.exec(rest)
  const body = rest.replace(FROM, ' ').replace(UNTIL, ' ')
  // 남은 글에 'N월 N일' 이 있거나 금액이 둘이면 무엇이 매달인지 모른다
  if (/\d{1,2}\s*월\s*(?:\d|부터|까지)/.test(body) || [...body.matchAll(new RegExp(WON.source, 'g'))].length !== 1) return null
  const nm = NAME.exec(body)
  const amount = monthlyWon(body)
  if (!nm || !(amount >= 10_000)) return null
  const d = DAY.exec(body.replace(WON, ' '))
  const day = !d ? null : d[2] ? Number(d[2]) : 31
  if (day !== null && (day < 1 || day > 31)) return null
  const fromMonth = !from ? undefined : from[1] ? Number(from[1]) : from[2] ? ('next' as const) : undefined
  const untilMonth = until ? Number(until[1]) : undefined
  if ((typeof fromMonth === 'number' && (fromMonth < 1 || fromMonth > 12)) || (untilMonth !== undefined && (untilMonth < 1 || untilMonth > 12))) return null
  const span = MONTHS.exec(body)
  const months = !span ? undefined : span[1] ? Number(span[1]) : span[3] ? Number(span[3]) : span[2] ? ({ 일: 1, 이: 2 }[span[2]] ?? Number(span[2])) * 12 : 6
  const name = nameOf(nm)
  return { clientId: ids[0], field: 'monthlyFee', value: name, heard: `${who} 매달 받는 돈 넣기`, monthly: { name, amount, day, ...(months && months <= 36 ? { months } : {}), ...(fromMonth ? { from: fromMonth } : {}), ...(untilMonth ? { until: untilMonth } : {}) }, ask: true }
}
