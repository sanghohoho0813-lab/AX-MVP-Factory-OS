/**
 * 재무제표(표준재무제표증명 · 재무상태표 · 손익계산서) 글자 → 매출 · 영업이익 · 순이익 · 자산 · 부채 (D-168)
 * + 가지급금(주임종 채권) · 미처분이익잉여금 · 전기 순이익 (D-305 — 절세 설계 현황).
 *
 * 줄마다 '과목 이름 + 숫자' 를 찾는다. 숫자가 둘 이상이면 앞의 것이 당기(올해)다(재무제표는 당기 → 전기 순).
 * 단위: '(단위 : 천원)' '(단위: 백만원)' 이 있으면 곱한다. 손실 과목(영업손실 · 당기순손실) · (123) · △123 · -123 은 음수.
 * 규칙 계산이다. 못 읽으면 그 값은 내지 않는다(지어내지 않는다).
 */

import { fixAmountNoise, joinNumberOnlyLines, ocrNear } from './ocrNumbers'
export interface FinStatementValues {
  revenue?: number
  operatingProfit?: number
  netIncome?: number
  totalAssets?: number
  totalLiabilities?: number
  /** D-305: 가지급금 · 주주임원종업원 채권(대여금) 합 — 절세 설계 '가지급금 잔액' */
  loanBalance?: number
  /** D-305: 미처분이익잉여금(음수면 미처리결손금) — 절세 설계 '배당 가능한 이익' */
  retainedEarnings?: number
  /** D-305: 당기순이익 줄의 둘째 숫자(전기) — 절세 설계 '순이익 — 직전 연도' */
  netIncomePrev?: number
  /** D-406: 매출액 줄의 둘째 숫자(전기) — 매출 추이(작년보다 +N%) */
  revenuePrev?: number
  /** D-409: 가지급금 · 주임종 채권 줄의 둘째 숫자(전기 말) 합 — 한 줄이라도 둘째 숫자가 없으면 없음 */
  loanBalancePrev?: number
  /** D-409: 미처분이익잉여금 줄의 둘째 숫자(전기 말) */
  retainedEarningsPrev?: number
  /** D-419: 손익계산서 경상연구개발비 · 연구개발비(당기) — 무형자산 '개발비' 는 아님 */
  rnd?: number
  /** D-1104 결산 한 장 — 지난해와 견줄 때 쓰는 것(전기 칸 · 원가 · 판매관리비 · 이자비용). 부호를 알 수 없는 전기 손실은 내지 않는다 */
  operatingProfitPrev?: number
  totalAssetsPrev?: number
  totalLiabilitiesPrev?: number
  costOfSales?: number
  costOfSalesPrev?: number
  sga?: number
  sgaPrev?: number
  interest?: number
  interestPrev?: number
  /** 당기가 몇 달인지 — 첫해 · 가결산은 열두 달이 아니다(기간을 못 읽었으면 없음) */
  months?: number
  /** 당기 끝나는 날 'YYYY-MM-DD'(읽었으면) */
  endsOn?: string
  /** 당기 결산 연도(찾았으면) */
  year?: string
  /**
   * D-418 재무제표 안의 셈이 맞아 스스로 확인된 값 — 'revenue' · 'revenuePrev' · 'operatingProfit' · 'netIncome' · 'netIncomePrev' ·
   * 'totalAssets' · 'totalLiabilities'(전기는 'Prev'). 매출 − 매출원가 = 매출총이익 · 매출총이익 − 판관비 = 영업이익 ·
   * 법인세차감전순이익 − 법인세비용 = 당기순이익 · 자산총계 = 부채총계 + 자본총계 가 원 단위까지 맞을 때만.
   */
  verified?: string[]
}

/** 가지급금 · 주임종 채권(대여금) — 특수관계자에게 빌려준 돈. 일반 '단기대여금' 은 남에게 빌려준 것일 수 있어 넣지 않는다 */
const LOAN = /^(?:[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩIVX]+\s*[.)]?\s*|\d{1,2}\s*[.)]\s*|[(（]?\d{1,2}[)）]\s*)?(?:(?:단\s*기\s*|장\s*기\s*)?대\s*여\s*금\s*[(（]\s*가\s*지\s*급\s*금\s*[)）]|가\s*지\s*급\s*금|주\s*[.·ㆍ,]?\s*임\s*[.·ㆍ,]?\s*종\s*(?:단\s*기|장\s*기)?\s*(?:채\s*권|대\s*여\s*금)|주\s*주\s*[.·ㆍ,]?\s*임\s*원\s*[.·ㆍ,]?\s*종\s*업\s*원\s*(?:단\s*기|장\s*기)?\s*(?:채\s*권|대\s*여\s*금))/
const RETAINED = /^(?:[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩIVX]+\s*[.)]?\s*|\d{1,2}\s*[.)]\s*|[(（]?\d{1,2}[)）]\s*)?미\s*처\s*분\s*이\s*익\s*잉\s*여\s*금(\s*[(（]\s*미\s*처\s*리\s*결\s*손\s*금\s*[)）])?/

const ITEMS: ['revenue' | 'operatingProfit' | 'netIncome' | 'totalAssets' | 'totalLiabilities', RegExp, boolean][] = [
  ['revenue', /^(?:[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩIVX]+\s*[.)]?\s*|\d{1,2}\s*[.)]\s*)?(?:매\s*출\s*액|영\s*업\s*수\s*익|수\s*익\s*\(\s*매\s*출\s*액\s*\))/, false],
  ['operatingProfit', /^(?:[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩIVX]+\s*[.)]?\s*|\d{1,2}\s*[.)]\s*)?영\s*업\s*(이\s*익|손\s*실|이\s*익\s*\(\s*손\s*실\s*\))/, true],
  ['netIncome', /^(?:[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩIVX]+\s*[.)]?\s*|\d{1,2}\s*[.)]\s*)?당\s*기\s*순\s*(이\s*익|손\s*실|이\s*익\s*\(\s*손\s*실\s*\))/, true],
  ['totalAssets', /^(?:[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩIVX]+\s*[.)]?\s*)?자\s*산\s*총\s*계/, false],
  ['totalLiabilities', /^(?:[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩIVX]+\s*[.)]?\s*)?부\s*채\s*총\s*계/, false],
]

const NUM = /(\(\s*[\d,]+\s*\)|[△▲-]?\s*\d{1,3}(?:,\d{3})+|[△▲-]?\s*\d{4,})/g

function unitOf(text: string): number {
  const m = /단\s*위\s*[:：]?\s*(백만\s*원|천\s*원|원)/.exec(text)
  if (!m) return 1
  if (/백만/.test(m[1])) return 1_000_000
  if (/천/.test(m[1])) return 1_000
  return 1
}

function valueOf(token: string): number | null {
  const neg = /^\(|^[△▲-]/.test(token.trim())
  const n = Number(token.replace(/[^\d]/g, ''))
  if (!Number.isFinite(n)) return null
  return neg ? -n : n
}

/** '제 7(당)기 2025년 12월 31일 현재' · '제 7(당)기 2024년 4월 1일부터 2025년 3월 31일까지' → 당기 끝 해(전기 글은 빼고) */
const CUR_HEAD = /제\s*\d+\s*[(（]?\s*당\s*[)）]?\s*기/
function curYearOfLine(line: string): number | null {
  const m = CUR_HEAD.exec(line)
  if (!m) return null
  let span = line.slice(m.index + m[0].length)
  const prevAt = span.search(/제\s*\d+\s*[(（]?\s*전\s*[)）]?\s*기/)
  if (prevAt >= 0) span = span.slice(0, prevAt)
  const ys = [...span.matchAll(/(20\d{2})/g)].map((x) => Number(x[1]))
  return ys.length ? ys[ys.length - 1] : null
}

/**
 * D-413 여러 해 재무제표를 한 PDF 로 합쳐 올리면(2023 · 2024 · 2025 순서로 붙인 파일) 예전에는 파일 앞쪽 해만 읽어
 * 옛날 해가 앞이면 그 해 숫자가 회사 정보에 들어갔다. '(당)기' 머리줄의 해가 둘 이상이면 가장 최근 해 부분만 읽는다.
 * 한 해 재무제표(재무상태표 · 손익계산서 머리줄이 같은 해)는 예전과 같다.
 */
export function parseFinancialStatement(text: string): FinStatementValues {
  text = fixAmountNoise(String(text || ''))
  const all = text.split(/\r?\n/)
  const heads = all.map((l, i) => ({ i, y: curYearOfLine(l) })).filter((h): h is { i: number; y: number } => h.y !== null)
  const years = new Set(heads.map((h) => h.y))
  if (years.size >= 2) {
    const maxY = Math.max(...years)
    const parts = heads.flatMap((h, k) => (h.y === maxY ? [all.slice(k === 0 ? 0 : h.i, k + 1 < heads.length ? heads[k + 1].i : all.length).join('\n')] : []))
    let picked = parts.join('\n')
    // 단위 줄이 그 부분에 없으면 파일의 첫 단위 줄을 앞에(천원 · 백만원 재무제표)
    if (!/단\s*위/.test(picked)) {
      const u = all.find((l) => /단\s*위\s*[:：]?\s*(백만\s*원|천\s*원|원)/.test(l))
      if (u) picked = `${u}\n${picked}`
    }
    return parseOneStatement(picked)
  }
  return parseOneStatement(text)
}

/**
 * D-1104 한 파일에 든 모든 해 — 해마다 한 벌(합친 PDF 는 여러 벌 · 보통은 한 벌). 읽는 규칙은 위와 같고, 가장 최근 해만 고르지 않을 뿐이다.
 */
export function parseFinancialStatements(text: string): FinStatementValues[] {
  const body = fixAmountNoise(String(text || ''))
  const all = body.split(/\r?\n/)
  const heads = all.map((l, i) => ({ i, y: curYearOfLine(l) })).filter((h): h is { i: number; y: number } => h.y !== null)
  const years = [...new Set(heads.map((h) => h.y))].sort((a, b) => b - a)
  if (years.length < 2) return [parseOneStatement(body)]
  const unit = all.find((l) => /단\s*위\s*[:：]?\s*(백만\s*원|천\s*원|원)/.test(l))
  return years.map((y) => {
    const part = heads.flatMap((h, k) => (h.y === y ? [all.slice(k === 0 ? 0 : h.i, k + 1 < heads.length ? heads[k + 1].i : all.length).join('\n')] : [])).join('\n')
    const v = parseOneStatement(!/단\s*위/.test(part) && unit ? `${unit}\n${part}` : part)
    return { ...v, year: String(y) }
  })
}

/** D-419 경상연구개발비 · 연구개발비 · 경상개발비 */
const RND = /^(?:[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩIVX]+\s*[.)]?\s*|\d{1,2}\s*[.)]\s*|[(（]?\d{1,2}[)）]\s*)?(?:경\s*상\s*(?:연\s*구\s*)?개\s*발\s*비|연\s*구\s*(?:개\s*발\s*)?비)/

/** D-418 셈 확인에만 쓰는 과목(회사 정보로는 내지 않는다) */
const PFX = String.raw`^(?:[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩIVX]+\s*[.)]?\s*|\d{1,2}\s*[.)]\s*|[(（]?\d{1,2}[)）]\s*)?`
const CHECK_ITEMS: [string, RegExp, boolean][] = [
  ['costOfSales', new RegExp(PFX + String.raw`매\s*출\s*원\s*가`), false],
  ['grossProfit', new RegExp(PFX + String.raw`매\s*출\s*총\s*(이\s*익|손\s*실|이\s*익\s*\(\s*손\s*실\s*\))`), true],
  ['sga', new RegExp(PFX + String.raw`판\s*매\s*비\s*(?:와|및)?\s*(?:일\s*반\s*)?관\s*리\s*비`), false],
  ['pretax', new RegExp(PFX + String.raw`법\s*인\s*세\s*(?:비\s*용\s*)?차\s*감\s*전\s*(?:순\s*)?(이\s*익|손\s*실|이\s*익\s*\(\s*손\s*실\s*\))`), true],
  ['incomeTax', new RegExp(PFX + String.raw`법\s*인\s*세\s*(?:비\s*용|등)(?!\s*차\s*감)`), false],
  ['totalEquity', new RegExp(PFX + String.raw`자\s*본\s*총\s*계`), false],
  ['interest', new RegExp(PFX + String.raw`이\s*자\s*비\s*용`), false],
]

const YMD = String.raw`(20\d{2})\s*[년.\-/]\s*(\d{1,2})\s*[월.\-/]\s*(\d{1,2})\s*일?`
const PERIOD = new RegExp(String.raw`${YMD}\s*\.?\s*(?:부\s*터|에서|~|-|\u2013|\u223c)\s*${YMD}`, 'g')
const AS_OF = new RegExp(String.raw`${YMD}\s*현\s*재`)
/** 당기가 언제 끝나고 몇 달인지 — '2026년 1월 1일부터 2026년 12월 31일까지' · 재무상태표만 있으면 '12월 31일 현재'(달 수는 모름) */
function periodOf(text: string, year: string | undefined): { months?: number; endsOn?: string } {
  const pad = (v: string) => v.padStart(2, '0')
  for (const m of text.matchAll(PERIOD)) {
    if (year && m[4] !== year) continue
    const months = (Number(m[4]) - Number(m[1])) * 12 + Number(m[5]) - Number(m[2]) + (Number(m[6]) >= Number(m[3]) ? 1 : 0)
    if (months >= 1 && months <= 12) return { months, endsOn: `${m[4]}-${pad(m[5])}-${pad(m[6])}` }
  }
  const a = AS_OF.exec(text)
  return a && (!year || a[1] === year) ? { endsOn: `${a[1]}-${pad(a[2])}-${pad(a[3])}` } : {}
}

type Cols = Record<string, [number | undefined, number | undefined]>
/** D-446 셈 넷(매출−원가=총이익 · 총이익−판관비=영업이익 · 세전−법인세=순이익 · 자산=부채+자본)에서 한 칸만 틀렸으면 고친다. 고친 [과목, 열] */
function repairByIdentity(cols: Cols, raw: Record<string, string>, loss: Record<string, boolean>, unit: number): [string, 0 | 1][] {
  const done: [string, 0 | 1][] = []
  // a = b + c 꼴로: [a, b, c]
  const ids: [string, string, string][] = [['revenue', 'costOfSales', 'grossProfit'], ['grossProfit', 'sga', 'operatingProfit'], ['pretax', 'incomeTax', 'netIncome'], ['totalAssets', 'totalLiabilities', 'totalEquity']]
  const tokenOf = (k: string, c: 0 | 1) => (raw[k] ?? '').trim().split(/\s+/).filter((t) => /\d/.test(t))[c] ?? ''
  for (let round = 0; round < 2; round++) {
    for (const c of [0, 1] as const) {
      for (const [a, b, d] of ids) {
        const g = (k: string) => cols[k]?.[c]
        const A = g(a), B = g(b), D = g(d)
        if (A !== undefined && B !== undefined && D !== undefined && A === B + D) continue
        // 고칠 후보 — 나머지 두 칸이 있어야 한다
        const cands: [string, number | undefined][] = [[a, B !== undefined && D !== undefined ? B + D : undefined], [b, A !== undefined && D !== undefined ? A - D : undefined], [d, A !== undefined && B !== undefined ? A - B : undefined]]
        const hits = cands.filter(([k, e]) => e !== undefined && e !== 0 && raw[k] !== undefined && ocrNear(tokenOf(k, c), e / unit) && (loss[k] || e > 0))
        if (hits.length !== 1) continue
        const [k, e] = hits[0]
        const prev = cols[k] ?? [undefined, undefined]
        cols[k] = c === 0 ? [e, prev[1]] : [prev[0], e]
        done.push([k, c])
      }
    }
  }
  return done
}

function parseOneStatement(text: string): FinStatementValues {
  const out: FinStatementValues = {}
  if (!text || !/(재무|손익|대차|자산|매출)/.test(text)) return out
  const unit = unitOf(text)
  // D-414 표 칸이 줄마다 따로 나온 글은 숫자 줄을 앞 줄에 붙여 읽는다
  const lines = joinNumberOnlyLines(text.split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean))
  const loanSeen = new Set<string>()
  let loanPrevOk = true
  // D-418 셈 확인용 — 과목마다 [당기, 전기](손실 과목은 음수)
  const cols: Record<string, [number | undefined, number | undefined]> = {}
  // D-446 셈으로 고칠 때 볼 원래 글(과목 뒤) — 글자 인식이 쉼표를 숫자로('2,400,000,000' → '22400,000,000') 읽은 칸을 찾는다
  const rawRest: Record<string, string> = {}
  const lossOf: Record<string, boolean> = {}
  const colOf = (key: string, nums: number[], loss: boolean, rest = '') => {
    if (cols[key]) return
    const sign = (v: number | undefined) => (v === undefined ? undefined : loss && v > 0 ? -v * unit : v * unit)
    cols[key] = [sign(nums[0]), sign(nums[1])]
    rawRest[key] = rest
    lossOf[key] = loss
  }
  for (const line of lines) {
    for (const [key, re, lossable] of CHECK_ITEMS) {
      const m = re.exec(line)
      if (!m || cols[key]) continue
      const nums = [...line.slice(m[0].length).matchAll(NUM)].map((x) => valueOf(x[0])).filter((v): v is number => v !== null)
      if (nums.length) colOf(key, nums, lossable && /손\s*실/.test(m[0]) && !/이\s*익/.test(m[0]), line.slice(m[0].length))
    }
    for (const [key, re, lossable] of ITEMS) {
      if (out[key] !== undefined) continue
      const m = re.exec(line)
      if (!m) continue
      const rest = line.slice(m[0].length)
      const nums = [...rest.matchAll(NUM)].map((x) => valueOf(x[0])).filter((v): v is number => v !== null)
      if (nums.length === 0) continue
      let v = nums[0] * unit
      // '영업손실 30,000' — 손실 과목인데 부호가 없으면 음수로
      if (lossable && /손\s*실/.test(m[0]) && !/이\s*익/.test(m[0]) && v > 0) v = -v
      out[key] = v
      colOf(key, nums, lossable && /손\s*실/.test(m[0]) && !/이\s*익/.test(m[0]), rest)
      // D-305: 당기순이익 줄의 둘째 숫자는 전기(직전 연도). '당기순손실' 처럼 손실만 적힌 줄은 전기 부호를 알 수 없어 내지 않는다
      if (key === 'netIncome' && nums.length >= 2 && /이\s*익/.test(m[0])) out.netIncomePrev = nums[1] * unit
      // D-406: 매출액 줄의 둘째 숫자도 전기(직전 연도) — 0 이하이면 비교하지 않는다
      if (key === 'revenue' && nums.length >= 2 && nums[1] > 0) out.revenuePrev = nums[1] * unit
    }
    // D-305: 가지급금 · 주임종 채권은 서로 다른 과목이면 더한다(둘 다 적힌 재무상태표도 있다) — 같은 과목이 또 나오면(다른 쪽 · 비교표) 처음 것만
    //   미처분이익잉여금은 처음 것
    const lm = LOAN.exec(line)
    const lk = lm ? lm[0].replace(/[^가-힣]/g, '') : ''
    if (lm && !loanSeen.has(lk)) {
      const ns = [...line.slice(lm[0].length).matchAll(NUM)].map((x) => valueOf(x[0])).filter((v): v is number => v !== null)
      const n = ns[0]
      if (n !== undefined) {
        loanSeen.add(lk)
        out.loanBalance = (out.loanBalance ?? 0) + Math.max(0, n) * unit
        if (ns.length >= 2) out.loanBalancePrev = (out.loanBalancePrev ?? 0) + Math.max(0, ns[1]) * unit
        else loanPrevOk = false
      }
    }
    // D-419 경상연구개발비 · 연구개발비 — 세액공제 줄('…에 대한 세액공제')은 아님 · 무형자산 '개발비' 는 아님
    const dm = out.rnd === undefined && !/공\s*제/.test(line) ? RND.exec(line) : null
    if (dm) {
      const ns = [...line.slice(dm[0].length).matchAll(NUM)].map((x) => valueOf(x[0])).filter((v): v is number => v !== null)
      if (ns[0] !== undefined && ns[0] > 0) out.rnd = ns[0] * unit
    }
    const rm = out.retainedEarnings === undefined ? RETAINED.exec(line) : null
    if (rm) {
      const ns = [...line.slice(rm[0].length).matchAll(NUM)].map((x) => valueOf(x[0])).filter((v): v is number => v !== null)
      if (ns[0] !== undefined) out.retainedEarnings = ns[0] * unit
      if (ns.length >= 2) out.retainedEarningsPrev = ns[1] * unit
    }
  }
  if (!loanPrevOk) delete out.loanBalancePrev
  // D-446 셈이 안 맞는 칸 하나 — 다른 두 칸으로 셈한 값이 그 칸의 원래 글자에서 한두 글자만 빼면 되는 숫자면(쉼표를 숫자로 · 괄호가 낌) 그 값으로.
  //        예: 매출 '22400,000,000'(쉼표가 2 로) — 원가 15억 + 총이익 9억 = 24억, 글자 '22400000000' 에서 2 하나를 빼면 '2400000000' → 24억
  const fixed = repairByIdentity(cols, rawRest, lossOf, unit)
  for (const [k, c] of fixed) {
    const v = cols[k]?.[c]
    if (v === undefined) continue
    if (c === 0 && (k === 'revenue' || k === 'operatingProfit' || k === 'netIncome' || k === 'totalAssets' || k === 'totalLiabilities')) out[k] = v
    if (c === 1 && k === 'revenue' && v > 0) out.revenuePrev = v
    if (c === 1 && k === 'netIncome') out.netIncomePrev = v
  }
  // D-418 셈이 원 단위까지 맞는 값 — 스캔(OCR) 글이어도 잘못 읽었을 가능성이 아주 낮다
  const verified: string[] = []
  for (const c of [0, 1] as const) {
    const g = (k: string) => cols[k]?.[c]
    const tag = (k: string) => verified.push(c === 0 ? k : `${k}Prev`)
    const rev = g('revenue'), cos = g('costOfSales'), gp = g('grossProfit'), sga = g('sga'), op = g('operatingProfit')
    const pre = g('pretax'), tax = g('incomeTax'), ni = g('netIncome'), ta = g('totalAssets'), tl = g('totalLiabilities'), te = g('totalEquity')
    if (rev !== undefined && cos !== undefined && gp !== undefined && rev - cos === gp) tag('revenue')
    if (gp !== undefined && sga !== undefined && op !== undefined && gp - sga === op) tag('operatingProfit')
    if (pre !== undefined && tax !== undefined && ni !== undefined && pre - tax === ni) tag('netIncome')
    if (ta !== undefined && tl !== undefined && te !== undefined && ta === tl + te) {
      tag('totalAssets')
      tag('totalLiabilities')
    }
  }
  if (verified.length) out.verified = verified
  // D-1104 지난해와 견줄 칸 — 전기 손익은 '이익' 이라고 적힌 줄이거나 셈이 맞은 것만(손실만 적힌 줄은 전기 부호를 모른다)
  const prevOf = (k: string) => cols[k]?.[1]
  const surePrev = (k: string) => !lossOf[k] || verified.includes(`${k}Prev`)
  if (prevOf('operatingProfit') !== undefined && surePrev('operatingProfit')) out.operatingProfitPrev = prevOf('operatingProfit')
  if (prevOf('totalAssets') !== undefined) out.totalAssetsPrev = prevOf('totalAssets')
  if (prevOf('totalLiabilities') !== undefined) out.totalLiabilitiesPrev = prevOf('totalLiabilities')
  for (const k of ['costOfSales', 'sga', 'interest'] as const) {
    const [now, before] = cols[k] ?? []
    if (now !== undefined) out[k] = now
    if (before !== undefined) out[`${k}Prev`] = before
  }
  const y = /(20\d{2})\s*년\s*(?:0?1[0-2]|0?[1-9])\s*월\s*\d{1,2}\s*일\s*(?:현재|까지)/.exec(text) ?? /제\s*\d+\s*\(?\s*당\s*\)?\s*기[^\d]{0,12}(20\d{2})/.exec(text)
  if (y) out.year = y[1]
  const period = periodOf(text, out.year)
  if (period.months !== undefined) out.months = period.months
  if (period.endsOn) out.endsOn = period.endsOn
  return out
}
