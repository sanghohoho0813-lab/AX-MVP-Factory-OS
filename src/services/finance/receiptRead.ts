/**
 * D-1071 영수증 읽기 — 사진에서 읽은 글(영수증 · 카드 전표 · 카드 결제 문자 · 주문 화면) → 낸 돈 · 쓴 날 · 가게.
 *
 *  - 또렷한 것만 채운다. 낸 돈을 이르는 말(결제금액 · 합계 …)이 없으면 금액을 비워 둔다 — 가장 큰 숫자를 짐작해 넣지 않는다.
 *  - 할인 뒤에 낸 돈이 합계보다 먼저 · 받은 돈 · 거스름돈 · 누적 · 부가세는 낸 돈이 아니다.
 *  - 두 번 읽은 글이 서로 다르거나 맞춰 볼 숫자가 없으면 `unsure` — 화면이 '맞춰 봐 주세요' 를 붙인다.
 *  - 규칙으로 읽는다(AI 아님 · 사진과 글을 밖으로 보내지 않는다). 읽기를 고치면 표(__tests__/receiptCases.ts)에 그 영수증을 먼저 적는다.
 */
import type { CostCategory } from './financeCore'
import { spentOn } from './moneyWords'

export type ReceiptField = 'shop' | 'amount' | 'date'
export interface ReceiptRead {
  shop: string
  /** 낸 돈(원) — 모르면 0 */
  amount: number
  /** 쓴 날 — 모르면 '' */
  date: string
  /** 같은 날 같은 가게의 다른 영수증을 가르는 것(승인번호 · 시각) */
  mark: string
  cash: boolean
  /** 취소 · 환불 전표 — 비용이 아니다 */
  canceled: boolean
  /** 달러 영수증 — 원으로 얼마인지는 모른다 */
  dollar: boolean
  category: CostCategory
  unsure: ReceiptField[]
}
export const EMPTY_RECEIPT: ReceiptRead = { shop: '', amount: 0, date: '', mark: '', cash: false, canceled: false, dollar: false, category: 'etc', unsure: [] }

/* ------------------------------------------------------------------ */
/* 금액                                                                  */
/* ------------------------------------------------------------------ */

/** 13,000 · 18.,800(점이 섞여 읽힘) · 1,203,400 · 24500원 — 별표 섞인 번호 · 전화 · 사업자번호는 아니다 */
const MONEY = /(?<![\d*.,/:-])([-−]\s?)?(\d{1,3}(?:\s?[.,]{1,2}\s?\d{3})+|\d{3,8}(?=\s*원))(?![\d*/:-]|[.,]\d)/g
const moneyIn = (line: string): number[] => [...line.matchAll(MONEY)].map((m) => Number(m[2].replace(/\D/g, '')) * (m[1] ? -1 : 1))
/** 금액 이름 뒤에 쉼표 없이 읽힌 숫자('합계 13000') — 이름이 또렷한 줄에서만 */
const plainEnd = (line: string): number[] => {
  const m = /(?<![\d,.*:/-])(\d{3,8})\s*(?:원|!)?\s*$/.exec(line)
  return m ? [Number(m[1])] : []
}

const NOT_PAID = /부\s*가\s*(?:가\s*치\s*)?세|공\s*급(?!\s*대\s*가)|과\s*세|면\s*세|할\s*인|거\s*스\s*름|받\s*은|잔\s*액|잔\s*여|누\s*적|포\s*인\s*트|적\s*립|봉\s*사\s*료|단\s*가|상\s*품\s*가|상\s*품\s*금|주\s*문\s*금\s*액|배\s*송|한\s*도|쿠\s*폰|보\s*증\s*금|미\s*수|원\s*거\s*래|취\s*소|환\s*불/
const PAID = /(?:결\s*제|승\s*인|청\s*구|받\s*을|받\s*으\s*실|내\s*실|지\s*불|납\s*부|판\s*매|이\s*용)\s*(?:하\s*신|하\s*실|할)?\s*금\s*액|총\s*결\s*제|결\s*제\s*합\s*계|(?:결\s*제|정\s*산|납\s*부|청\s*구)\s*요\s*금|영\s*수\s*(?:금\s*)?액|공\s*급\s*대\s*가|충\s*전\s*금\s*액|카\s*드\s*(?:결\s*제|금\s*액)|(?:신\s*용|체\s*크)\s*카\s*드/
const BEST = /결\s*제\s*(?:하\s*신\s*)?금\s*액|총\s*결\s*제|받\s*(?:으\s*실|을)\s*금\s*액|승\s*인\s*금\s*액|결\s*제\s*요\s*금|영\s*수\s*(?:금\s*)?액/
const TOTAL = /합\s*계|총\s*(?:금\s*)?액|총\s*계|(?:^|\s)total\b/i
/** 차표 · 호출 택시 — 낸 돈 이름이 따로 없을 때만, 깎아 준 줄이 없을 때만 */
const FARE = /(?:운\s*행|운\s*임|이\s*용|주\s*차|미\s*터)\s*요\s*금/

/** 이름이 있는 줄의 금액 — 그 줄에 없으면 바로 다음 줄이 숫자뿐일 때 그 숫자(흩어져 읽힌 글) */
function labelled(lines: readonly string[], re: RegExp): number[] {
  const out: number[] = []
  lines.forEach((l, i) => {
    if (!re.test(l) || NOT_PAID.test(l)) return
    const here = moneyIn(l)
    const got = here.length ? here : plainEnd(l)
    if (got.length) {
      out.push(got[got.length - 1])
      return
    }
    const next = lines[i + 1] ?? ''
    if (/^[-−]?[\d\s,.]+(?:원|!)?$/.test(next)) {
      const n = moneyIn(next)
      const v = n.length ? n : plainEnd(next)
      if (v.length) out.push(v[v.length - 1])
    }
  })
  return out
}
const lastOf = (list: readonly number[]): number | undefined => list[list.length - 1]
const lineWith = (lines: readonly string[], re: RegExp): number => {
  const l = lines.find((x) => re.test(x) && !/할\s*인|합\s*계/.test(x))
  const n = l ? moneyIn(l) : []
  return n[n.length - 1] ?? 0
}

function amountOf(lines: readonly string[]): { amount: number; firm: boolean } {
  const best = labelled(lines, BEST)
  const paid = labelled(lines, PAID)
  const total = labelled(lines, TOTAL)
  const fare = lines.some((l) => /할\s*인|쿠\s*폰/.test(l)) ? [] : labelled(lines, FARE)
  const amount = lastOf(best) ?? lastOf(paid) ?? lastOf(total) ?? lastOf(fare) ?? 0
  if (!amount) return { amount: 0, firm: false }
  const all = [...paid, ...total]
  const supply = lineWith(lines, /공\s*급(?!\s*대\s*가)|과\s*세\s*(?:물\s*품)?\s*(?:가\s*액|금\s*액)?/)
  const vat = lineWith(lines, /부\s*가\s*(?:가\s*치\s*)?세/)
  const tip = lineWith(lines, /봉\s*사\s*료/)
  const free = lineWith(lines, /면\s*세/)
  const adds = supply > 0 && vat > 0 && [supply + vat, supply + vat + tip, supply + vat + free].includes(Math.abs(amount))
  return { amount, firm: adds || all.filter((v) => v === amount).length > 1 }
}

/* ------------------------------------------------------------------ */
/* 날짜                                                                  */
/* ------------------------------------------------------------------ */

const iso = (y: number, m: number, d: number): string => {
  const t = new Date(Date.UTC(y, m - 1, d))
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : ''
}
const NOT_WHEN = /원\s*거\s*래|유\s*효|까\s*지|기\s*한|이\s*내|발\s*급|출\s*력|인\s*쇄|교\s*환|환\s*불|만\s*료|예\s*약|배\s*송|도\s*착|생\s*년|가\s*입/
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

function datesIn(lines: readonly string[], today: string): { date: string; rank: number }[] {
  const year = Number(today.slice(0, 4))
  const out: { date: string; rank: number }[] = []
  for (const l of lines) {
    if (NOT_WHEN.test(l)) continue
    const time = /\d{1,2}\s*:\s*\d{2}/.test(l)
    const said = /거\s*래|승\s*인|결\s*제|판\s*매|일\s*시|주\s*문|출\s*차|paid/i.test(l)
    const rank = (said ? 2 : 0) + (time ? 1 : 0) - (/입\s*차/.test(l) ? 2 : 0)
    const push = (d: string) => {
      if (d && d <= today) out.push({ date: d, rank })
    }
    for (const m of l.matchAll(/(?<!\d)(20\d{2})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})(?!\d)/g)) push(iso(Number(m[1]), Number(m[2]), Number(m[3])))
    // 26/12/14 — 사업자번호 조각(120-81-…)과 섞이지 않게 올해 · 지난해만
    for (const m of l.matchAll(/(?<![\d./-])(\d{2})\s*[./-]\s*(\d{2})\s*[./-]\s*(\d{2})(?![\d./-])/g)) {
      const y = 2000 + Number(m[1])
      if (y === year || y === year - 1) push(iso(y, Number(m[2]), Number(m[3])))
    }
    // 카드 문자 — 12/16 13:07(해가 없다)
    const sms = /(?<![\d./-])(\d{1,2})\s*[/.]\s*(\d{1,2})\s+\d{1,2}\s*:\s*\d{2}/.exec(l)
    if (sms) {
      const now = iso(year, Number(sms[1]), Number(sms[2]))
      push(now && now <= today ? now : iso(year - 1, Number(sms[1]), Number(sms[2])))
    }
    const en = /\b([a-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(20\d{2})/i.exec(l)
    if (en && MONTHS.includes(en[1].toLowerCase())) push(iso(Number(en[3]), MONTHS.indexOf(en[1].toLowerCase()) + 1, Number(en[2])))
  }
  return out
}
function dateOf(passes: readonly (readonly string[])[], today: string): { date: string; firm: boolean } {
  const all = passes.flatMap((p) => datesIn(p, today))
  if (all.length === 0) return { date: '', firm: false }
  const top = Math.max(...all.map((x) => x.rank))
  const best = [...new Set(all.filter((x) => x.rank === top).map((x) => x.date))]
  const date = best[0]
  const old = Date.parse(today) - Date.parse(date) > 370 * 86_400_000
  return { date, firm: best.length === 1 && !old }
}

/* ------------------------------------------------------------------ */
/* 가게                                                                  */
/* ------------------------------------------------------------------ */

const NAMED = /(?:가\s*맹\s*점\s*(?:명|이름)?|상\s*호\s*(?:명)?|매\s*장\s*(?:명)?|점\s*포\s*명|판\s*매\s*(?:자|처)|사\s*용\s*처|업\s*체\s*명)\s*[:：]\s*(.+)|^상\s*호\s+(\S.*?)\s+(?:성\s*명|대\s*표)/
/** 가게 이름이 아닌 줄 — 제목 · 주소 · 번호 · 이름표 */
const NOT_SHOP =
  /영\s*수\s*증|매\s*출\s*전\s*표|취\s*소|고\s*객\s*용|가\s*맹\s*점\s*용|회\s*원\s*용|신\s*용\s*카\s*드|현\s*금|체\s*크\s*카\s*드|승\s*인|주\s*문|계\s*산\s*서|재\s*발\s*행|발\s*신|receipt|invoice|web|date\s|^(?:서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|충청|전북|전남|전라|경북|경남|경상|제주)(?:\s|특|광|시|도)|(?:로|길)\s*\d|\d+\s*(?:층|호)(?:\s|$)|차\s*량|대\s*표\s*(?:자|이사)?\s*[:：]|사\s*업\s*자|카\s*드\s*(?:번|종)|일\s*시|할\s*부|합\s*계|금\s*액|부\s*가|공\s*급|단\s*가|수\s*량|요\s*금|결\s*제|문\s*의|감\s*사|어\s*서|교\s*환|누\s*적|입\s*차|출\s*차|배\s*송|배\s*달\s*(?:팁|비)|쿠\s*폰|할\s*인|^(?:출\s*발|도\s*착)\s|충\s*전|^\S*(?:뱅\s*크|은\s*행|카\s*드|페\s*이)$|테\s*이\s*블|번\s*호|전\s*화|주\s*소/i
const tidyShop = (s: string): string =>
  s
    .replace(/\s{2,}(?:대표|전화|TEL|사업자).*$/i, '')
    .replace(/(?:대표자?|전화|TEL|T\.)\s*[:：]?.*$/i, '')
    .replace(/\(?0\d{1,2}\)?[\s)-]*\d{3,4}[\s-]*\d{4}.*$/, '')
    .replace(/\s*\d{3}-\d{2}-\d{5}.*$/, '')
    .replace(/^[^가-힣A-Za-z0-9(㈜]+|[^가-힣A-Za-z0-9)]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40)
const hangul = (s: string) => (s.match(/[가-힣]/g) ?? []).length

function shopIn(lines: readonly string[]): { shop: string; named: boolean } {
  for (const l of lines) {
    const m = NAMED.exec(l)
    const v = m ? tidyShop(m[1] ?? m[2]) : ''
    if (v.length > 1) return { shop: v, named: true }
  }
  for (const l of lines.slice(0, 12)) {
    if (NOT_SHOP.test(l) || moneyIn(l).length || /\d{4}\s*[-./년]|\d{1,2}\s*:\s*\d{2}/.test(l)) continue
    const v = tidyShop(l)
    // 사진 가장자리의 얼룩은 낱글자 · 기호로 읽힌다 — 한글 두 자 이상만 이름으로 본다
    if (hangul(v) >= 2 && hangul(v) * 2 >= v.replace(/\s/g, '').length) return { shop: v, named: false }
  }
  return { shop: '', named: false }
}
/** 카드 결제 문자 — 금액 · 날짜 줄 다음이 가게 */
function smsShop(lines: readonly string[]): string {
  const at = lines.findIndex((l) => /\d{1,2}\s*[/.]\s*\d{1,2}\s+\d{1,2}\s*:\s*\d{2}/.test(l))
  if (at < 0) return ''
  const same = lines[at].replace(/^.*?\d{1,2}\s*[/.]\s*\d{1,2}\s+\d{1,2}\s*:\s*\d{2}\s*/, '')
  for (const l of [same, ...lines.slice(at + 1, at + 3)]) {
    const v = tidyShop(l.replace(/누\s*적.*$|잔\s*액.*$/, ''))
    if (v.length > 1 && /[가-힣A-Za-z]/.test(v)) return v
  }
  return ''
}

/* ------------------------------------------------------------------ */

const linesOf = (t: string) =>
  t
    .normalize('NFKC')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
const flat = (s: string) => s.replace(/[\s()㈜·.,-]/g, '').toLowerCase()

const CANCEL = /취\s*소\s*(?:전\s*표|금\s*액|승\s*인|매\s*출|거\s*래)|(?:승\s*인|매\s*출|거\s*래|결\s*제|카\s*드)\s*취\s*소/
/** 거의 모든 영수증 아래에 있는 취소하는 법 안내('결제취소 시 영수증과 카드를 지참 …') · '취소금액 0' — 취소한 전표가 아니다 */
const CANCEL_HOW = /취\s*소\s*(?:시(?!\s*[각간])|는|은|를|및|하|요\s*청|문\s*의|가\s*능|불\s*가|수\s*수\s*료|규\s*정|안\s*내)|이\s*내|지\s*참|문\s*의|바\s*랍|니\s*다|[세어]\s*요|경\s*우|취\s*소\s*금\s*액\s*[:：]?\s*0\s*원?\s*$/

/** rows — 줄 그대로 읽은 글(금액 이름과 숫자가 한 줄) · loose — 흩어진 글로 한 번 더 읽은 것(맞춰 보는 데) */
export function readReceipt(rows: string, loose: string, today: string): ReceiptRead {
  const a = linesOf(rows)
  const b = linesOf(loose)
  const text = [...a, ...b].join('\n')
  if (!text) return { ...EMPTY_RECEIPT }
  const unsure: ReceiptField[] = []
  const sms = /web\s*발신|\[.{0,6}발신\]/i.test(text) || (/카드/.test(text) && /승인\s*[가-힣]\s*[*＊]/.test(text))

  let amount: number
  let firm: boolean
  if (sms) {
    const all = [a, b].map((p) => p.filter((l) => !/누\s*적|잔\s*액|한\s*도/.test(l)).flatMap(moneyIn).filter((n) => n > 0))
    amount = all[0][0] ?? all[1][0] ?? 0
    firm = !!amount && all.every((l) => l.length === 0 || l[0] === amount) && new Set(all.flat()).size === 1
  } else {
    const x = amountOf(a)
    const y = amountOf(b)
    amount = x.amount || y.amount
    // 두 번 읽은 금액이 다르면 — 부가세까지 더해 맞는 쪽 · 아니면 '맞춰 봐 주세요'
    if (x.amount && y.amount && x.amount !== y.amount && y.firm && !x.firm) amount = y.amount
    const other = amount === x.amount ? y.amount : x.amount
    firm = (amount === x.amount ? x.firm : y.firm) || other === amount || b.some((l) => moneyIn(l).includes(amount) && amount === x.amount)
    if (other && other !== amount) firm = false
  }
  const dollar = !amount && /\$\s?\d|USD/i.test(text)
  const canceled = [...a, ...b].some((l) => CANCEL.test(l) && !CANCEL_HOW.test(l)) || amount < 0
  amount = Math.abs(amount)
  if (amount && !firm) unsure.push('amount')

  const when = dateOf([a, b], today)
  if (when.date && !when.firm) unsure.push('date')

  const s1 = sms ? { shop: smsShop(a), named: true } : shopIn(a)
  const s2 = sms ? { shop: smsShop(b), named: true } : shopIn(b)
  const shop = (s1.named && s1.shop) || (s2.named && s2.shop) || s1.shop || s2.shop
  if (shop && !(s1.named && s1.shop) && flat(s1.shop) !== flat(s2.shop)) unsure.push('shop')

  const approve = /승\s*인\s*(?:번\s*호)?\s*[:：]?\s*(\d{6,12})/.exec(text)?.[1] ?? ''
  const time = /(?<!\d)(\d{1,2}:\d{2}(?::\d{2})?)(?!\d)/.exec(a.find((l) => /20\d{2}\s*[-./년]|\d{1,2}[/.]\d{1,2}\s+\d{1,2}:/.test(l)) ?? '')?.[1] ?? ''
  const byName = spentOn(shop)
  const category = byName !== 'etc' ? byName : /승\s*차|(?:주|운)\s*행\s*(?:거\s*리|요\s*금)|하\s*이\s*패\s*스|차\s*량\s*번\s*호|주\s*차\s*(?:요\s*금|시\s*간)|휘\s*발\s*유|경\s*유|통\s*행\s*료/.test(text) ? 'travel' : 'etc'
  return { shop, amount, date: when.date, mark: approve || time, cash: /현\s*금\s*(?:영\s*수\s*증|결\s*제)|(?:^|\n)\s*현\s*금\s+[\d,]+/.test(text), canceled, dollar, category, unsure }
}

/** 읽은 것이 하나라도 있나 */
export const isBlankReceipt = (r: ReceiptRead): boolean => !r.amount && !r.date && !r.shop
/** 금액 · 날짜가 있어야 적을 수 있다 */
export const receiptReady = (r: Pick<ReceiptRead, 'amount' | 'date'>): boolean => r.amount > 0 && /^\d{4}-\d{2}-\d{2}$/.test(r.date)
