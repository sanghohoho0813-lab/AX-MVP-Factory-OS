/**
 * D-1104 결산 한 장 — 지난해와 올해를 나란히 놓고, 무엇이 달라졌는지 · 무엇을 같이 확인할지.
 *
 * 숫자는 finYears(재무제표 · 크레탑 · 회사 정보)에서 읽은 그대로, 여기서는 빼고 나누기만 한다.
 * 고객 종이에는 사실과 여쭤볼 것만 — 되는지 · 얼마 받는지 · 가능성은 쓰지 않는다. 가지급금처럼 만나서 할 이야기는 '나만 보기' 로.
 */
import type { ClientOpsRecord } from '../types/clientOps'
import { formatWon, readFact, usableFactValue, withFactValue, wonOf } from './customerFacts'
import type { Insight } from './clientInsights'
import { INSIGHT_TONE_LABEL } from './insightLabels'
import type { OutboundNotice } from './outbound'
import { finLabel, finNoticeKey } from './finLight'
import { josa } from '../lib/josa'
import { settleMonthOf } from './fiscalMonth'
import { peerFits, peerNote, peerOf, peerPick, type PeerTable } from './peers'
import { coverageOf, equityOf, finIsRecent, finYearsOf, type FinKey, type FinYear } from './finYears'

export interface FinRow {
  key: string
  label: string
  /** 앞선 해부터 — 못 읽은 칸은 '' */
  cells: string[]
  /** 달라진 만큼(최근 두 해) — 견줄 수 없으면 '' */
  diff: string
}

export interface FinSheet {
  companyName: string
  /** 앞선 해부터(둘 또는 셋) */
  years: FinYear[]
  /** '2025년 · 2026년' 또는 '2025년 3월 결산 …' */
  heads: string[]
  rows: FinRow[]
  /** 달라진 것 — 그대로 읽어 드려도 되는 문장 */
  lines: string[]
  /** 같이 확인할 것 — 대표님께 여쭤볼 것 */
  asks: string[]
  /** 나만 보기 — 가지급금 · 잉여금처럼 만나서 할 이야기 */
  inner: string[]
  /** 종이 아래 적는 말 — 출처 · 첫해 · 세무사 확인 */
  notes: string[]
}

const pct1 = (v: number): string => `${(Math.round(v * 10) / 10).toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
const pct0 = (v: number): string => `${Math.round(v).toLocaleString('ko-KR')}%`
const signed = (won: number): string => `${won > 0 ? '+' : ''}${formatWon(won)}`

const ratio = (a: number | undefined, b: number | undefined): number | null => (a !== undefined && b !== undefined && b > 0 ? (a / b) * 100 : null)
/** 부채비율(%) — 자본이 0 이하면 셀 수 없다 */
function debtRatio(y: FinYear): number | 'none' | null {
  const e = equityOf(y.values)
  if (e === null) return null
  return e > 0 ? ((y.values.totalLiabilities ?? 0) / e) * 100 : 'none'
}

/** 늘고 준 만큼 — '+5억 2,000만원(+11%)'. 앞 해가 0 이하거나 손실이면 비율은 뺀다 */
function wonDiff(a: number | undefined, b: number | undefined, profit = false): string {
  if (a === undefined || b === undefined) return ''
  const d = b - a
  if (Math.abs(d) < 10_000) return '그대로'
  if (profit && a < 0 && b >= 0) return `${signed(d)}(흑자로)`
  if (profit && a >= 0 && b < 0) return `${signed(d)}(적자로)`
  const p = a > 0 && b >= 0 ? Math.round((d / a) * 100) : null
  return `${signed(d)}${p !== null && p !== 0 && Math.abs(p) < 1000 ? `(${p > 0 ? '+' : ''}${p}%)` : ''}`
}
const pointDiff = (a: number | null, b: number | null): string => (a === null || b === null ? '' : Math.abs(b - a) < 0.05 ? '그대로' : `${b > a ? '+' : '-'}${(Math.round(Math.abs(b - a) * 10) / 10).toLocaleString('ko-KR')}%p`)

const WON_ROWS: readonly (readonly [FinKey, string])[] = [['revenue', '매출'], ['costOfSales', '매출원가'], ['sga', '판매관리비'], ['operatingProfit', '영업이익'], ['interest', '이자비용'], ['netIncome', '순이익'], ['totalAssets', '자산'], ['totalLiabilities', '부채']]

/** 이 회사의 결산을 견줄 수 있는가 — 잇달은 두 해가 있어야 한다 */
export function finPair(years: readonly FinYear[]): { cur: FinYear; prev: FinYear } | null {
  const [cur] = years
  const prev = cur && years.find((y) => y.year === cur.year - 1)
  if (!cur || !prev) return null
  const both = (['revenue', 'netIncome', 'totalAssets'] as const).some((k) => cur.values[k] !== undefined && prev.values[k] !== undefined)
  return both ? { cur, prev } : null
}

export function buildFinSheet(record: ClientOpsRecord, years: readonly FinYear[] = finYearsOf(record)): FinSheet | null {
  const pair = finPair(years)
  if (!pair) return null
  const { cur, prev } = pair
  const older = years.find((y) => y.year === prev.year - 1)
  const list = [...(older ? [older] : []), prev, cur]
  const settle = settleMonthOf(record)
  const heads = list.map((y) => `${y.year}년${settle && settle !== 12 ? ` ${settle}월 결산` : ''}${y.months ? `(${y.months}개월)` : ''}`)
  // 소득금액증명은 사업소득금액이다 — 재무제표의 순이익과 이름을 가른다
  const personal = list.every((y) => y.source === '소득금액증명')
  // 첫해 · 사업연도를 바꾼 해 — 열두 달이 아니면 금액을 그대로 견주지 않는다
  const part12 = prev.months ? prev : cur.months ? cur : null
  const short = part12 !== null

  const rows: FinRow[] = []
  for (const [k, label] of WON_ROWS) {
    const v = list.map((y) => y.values[k])
    if (v.slice(-2).every((x) => x === undefined)) continue
    rows.push({ key: k, label: k === 'netIncome' && personal ? '사업소득' : label, cells: v.map((x) => (x === undefined ? '' : formatWon(x))), diff: short && !['totalAssets', 'totalLiabilities'].includes(k) ? '' : wonDiff(prev.values[k], cur.values[k], k === 'operatingProfit' || k === 'netIncome') })
  }
  const after = (key: string, row: FinRow) => {
    const at = rows.findIndex((r) => r.key === key)
    rows.splice(at < 0 ? rows.length : at + 1, 0, row)
  }
  const margin = list.map((y) => ratio(y.values.operatingProfit, y.values.revenue))
  if (margin.slice(-2).some((x) => x !== null)) after('operatingProfit', { key: 'margin', label: '영업이익률', cells: margin.map((x) => (x === null ? '' : pct1(x))), diff: pointDiff(margin[margin.length - 2], margin[margin.length - 1]) })
  const equity = list.map((y) => equityOf(y.values))
  if (equity.slice(-2).some((x) => x !== null)) after('totalLiabilities', { key: 'equity', label: '자본(자산 − 부채)', cells: equity.map((x) => (x === null ? '' : formatWon(x))), diff: wonDiff(equity[equity.length - 2] ?? undefined, equity[equity.length - 1] ?? undefined) })
  const debt = list.map(debtRatio)
  if (debt.slice(-2).some((x) => x !== null)) {
    const [a, b] = debt.slice(-2)
    after('equity', { key: 'debt', label: '부채비율', cells: debt.map((x) => (x === null ? '' : x === 'none' ? '셀 수 없음' : pct0(x))), diff: typeof a === 'number' && typeof b === 'number' ? (Math.round(b) === Math.round(a) ? '그대로' : `${b > a ? '+' : '-'}${Math.abs(Math.round(b) - Math.round(a)).toLocaleString('ko-KR')}%p`) : '' })
  }

  /* ── 달라진 것 ── */
  // 해를 그대로 적는다 — 4월에 2026년 결산을 보면 '지난해' 가 2026년인지 2025년인지 헷갈린다
  const was = `${prev.year}년`
  const lines: string[] = []
  const asks: string[] = []
  const [pv, cv] = [prev.values, cur.values]
  const growth = !short && pv.revenue && cv.revenue !== undefined && pv.revenue > 0 ? ((cv.revenue - pv.revenue) / pv.revenue) * 100 : null
  if (part12) lines.push(`${part12.year}년은 ${usableFactValue(record, 'establishedAt').startsWith(String(part12.year)) ? '첫해라 ' : ''}${part12.months}개월치예요 — 금액을 그대로 견주기 어려워 비율만 봐 주세요.`)
  else if (growth !== null && cv.revenue !== undefined && pv.revenue !== undefined) {
    if (Math.abs(growth) < 3) lines.push(`매출은 ${formatWon(cv.revenue)}으로 ${was}과 비슷합니다.`)
    else lines.push(`매출이 ${formatWon(Math.abs(cv.revenue - pv.revenue))}(${Math.abs(Math.round(growth))}%) ${growth > 0 ? '늘었습니다' : '줄었습니다'}.`)
    if (growth <= -10) asks.push('매출이 줄어든 까닭 — 거래처 한두 곳의 일인지, 전체가 줄었는지')
  }
  const [mPrev, mCur] = margin.slice(-2)
  if (pv.operatingProfit !== undefined && cv.operatingProfit !== undefined) {
    if (cv.operatingProfit < 0 && pv.operatingProfit >= 0) lines.push(`영업이익이 이익에서 ${formatWon(-cv.operatingProfit)} 손실로 바뀌었습니다.`)
    else if (cv.operatingProfit >= 0 && pv.operatingProfit < 0) lines.push(`영업이익이 손실에서 ${formatWon(cv.operatingProfit)} 이익으로 돌아섰습니다.`)
    else if (cv.operatingProfit < 0 && short) lines.push(`영업손실이 이어지고 있습니다(${formatWon(-cv.operatingProfit)}).`)
    else if (cv.operatingProfit < 0) lines.push(`영업손실이 ${formatWon(-pv.operatingProfit)}에서 ${formatWon(-cv.operatingProfit)}으로 ${cv.operatingProfit < pv.operatingProfit ? '커졌습니다' : '줄었습니다'}.`)
    else if (mPrev !== null && mCur !== null) {
      const per = (m: number) => formatWon(Math.round(m * 100) * 10_000)
      if (Math.abs(mCur - mPrev) < 0.3) lines.push(`1억원어치를 팔면 영업이익이 ${per(mCur)}쯤 남습니다 — ${was}과 비슷합니다(영업이익률 ${pct1(mCur)}).`)
      else lines.push(`1억원어치를 팔 때 남는 영업이익이 ${per(mPrev)}에서 ${per(mCur)}으로 ${mCur > mPrev ? '늘었습니다' : '줄었습니다'}(영업이익률 ${pct1(mPrev)} → ${pct1(mCur)}).`)
    }
  }
  const part = (k: 'costOfSales' | 'sga') => {
    const a = ratio(pv[k], pv.revenue)
    const b = ratio(cv[k], cv.revenue)
    return a !== null && b !== null ? { a, b, d: b - a } : null
  }
  const [cost, sga] = [part('costOfSales'), part('sga')]
  const worse = mPrev !== null && mCur !== null && mCur < mPrev - 0.3
  const moved = [cost ? { ...cost, name: '매출원가', key: 'cost' } : null, sga ? { ...sga, name: '판매관리비', key: 'sga' } : null].filter((x): x is NonNullable<typeof x> => !!x && (worse ? x.d >= 1 : x.d <= -1)).sort((a, b) => Math.abs(b.d) - Math.abs(a.d))[0]
  if (moved && mPrev !== null && mCur !== null && Math.abs(mCur - mPrev) >= 0.3) lines.push(`${moved.name}가 매출에서 차지하는 몫이 ${pct1(moved.a)}에서 ${pct1(moved.b)}로 ${moved.d > 0 ? '커졌습니다' : '줄었습니다'}.`)
  if (worse && moved?.key === 'cost') asks.push('원재료 값 · 외주비 · 납품 단가 가운데 무엇이 달라졌는지')
  const sgaUp = !short && pv.sga !== undefined && cv.sga !== undefined && cv.sga > pv.sga
  if (worse && moved?.key === 'sga' && !sgaUp) asks.push('매출이 줄어도 그대로 나가는 비용(급여 · 임차료)이 얼마인지')
  if (worse && moved?.key === 'sga' && sgaUp) asks.push('판매관리비에서 크게 늘어난 것(급여 · 임차료 · 광고비)이 한 번뿐인 비용인지, 계속 나갈 비용인지')
  if (worse && !moved && growth !== null && growth >= 5) asks.push('매출은 늘었는데 남는 비율이 줄었습니다 — 이익이 적게 남는 거래처 · 품목이 있는지')
  const nName = personal ? '사업소득' : '순이익'
  if (pv.netIncome !== undefined && cv.netIncome !== undefined) {
    if (pv.netIncome >= 0 && cv.netIncome < 0) lines.push(`${nName}이 ${formatWon(pv.netIncome)} 이익에서 ${formatWon(-cv.netIncome)} 손실로 바뀌었습니다.`)
    else if (pv.netIncome < 0 && cv.netIncome >= 0) lines.push(`${nName}이 손실에서 ${formatWon(cv.netIncome)} 이익으로 돌아섰습니다.`)
    else if (pv.operatingProfit === undefined && !short && cv.netIncome >= 0) lines.push(`${nName}은 ${formatWon(pv.netIncome)}에서 ${formatWon(cv.netIncome)}이 되었습니다.`)
    if (!short && cv.netIncome > 0 && cv.netIncome >= Math.max(pv.netIncome, 0) * 1.3 && cv.netIncome - pv.netIncome >= 30_000_000) asks.push('이익이 늘어 세금도 늘 수 있습니다 — 들어갈 공제 · 감면이 빠지지 않았는지 세무사님과 확인')
  }
  const [dPrev, dCur] = debt.slice(-2)
  if (dCur === 'none') {
    lines.push(`부채가 자산보다 많아 부채비율을 셀 수 없습니다${typeof dPrev === 'number' ? `(${was} ${pct0(dPrev)})` : ''}.`)
    asks.push('자본을 채울 계획(증자 · 이익 쌓기)이 있는지')
  } else if (typeof dPrev === 'number' && typeof dCur === 'number' && Math.abs(dCur - dPrev) >= 5) {
    lines.push(`부채비율이 ${pct0(dPrev)}에서 ${pct0(dCur)}${dCur > dPrev ? '로 높아졌습니다' : '로 낮아졌습니다'}.`)
    if (dCur - dPrev >= 20) asks.push('늘어난 부채가 은행 대출인지, 거래처에 줄 돈인지 — 갚을 날도')
  } else if (dPrev === 'none' && typeof dCur === 'number') lines.push(`자본이 다시 채워져 부채비율이 ${pct0(dCur)}가 되었습니다.`)
  const [iPrev, iCur] = [coverageOf(prev), coverageOf(cur)]
  const times = (v: number) => `${(Math.round(v * 10) / 10).toLocaleString('ko-KR')}배`
  if (iCur !== null && cv.operatingProfit !== undefined && cv.operatingProfit >= 0 && iCur < 3) {
    lines.push(`영업이익이 이자비용의 ${times(iCur)}입니다${iPrev !== null && iPrev > 0 ? `(${was} ${times(iPrev)})` : ''}.`)
    if (iCur < 1.5) asks.push('대출 금리 · 만기 — 낮추거나 늘릴 수 있는 것이 있는지')
  }

  /* ── 나만 보기 ── */
  const inner: string[] = []
  if (cv.loanBalance !== undefined && (cv.loanBalance > 0 || (pv.loanBalance ?? 0) > 0)) inner.push(`가지급금 ${pv.loanBalance !== undefined ? `${formatWon(pv.loanBalance)} → ` : ''}${formatWon(cv.loanBalance)}${pv.loanBalance !== undefined && cv.loanBalance > pv.loanBalance ? ' — 늘었어요' : ''}`)
  if (cv.retainedEarnings !== undefined) inner.push(`미처분이익잉여금 ${pv.retainedEarnings !== undefined ? `${formatWon(pv.retainedEarnings)} → ` : ''}${formatWon(cv.retainedEarnings)}`)

  // 회사 정보에 직접 적었거나 들은 숫자가 서류와 다르면 — 종이에는 서류 숫자만, 어느 쪽이 맞는지는 나만 본다
  for (const [k, label] of [['revenue', '매출'], ['operatingProfit', '영업이익'], ['netIncome', '순이익']] as const) {
    const f = readFact(record, k)
    const said = f && (f.source === 'manual' || f.source === 'meeting') && f.asOf.startsWith(String(cur.year)) ? wonOf(f.value) : null
    const doc = cv[k]
    if (said !== null && doc !== undefined && Math.abs(said - doc) >= Math.max(10_000, Math.abs(doc) * 0.005)) inner.push(`회사 정보에는 ${cur.year}년 ${label}이 ${formatWon(said)}으로 적혀 있어요 — 여기서는 서류의 ${formatWon(doc)}으로 견줬어요`)
  }

  const from = [...new Set(list.slice(-2).map((y) => (y.source === '다음 해 재무제표' ? '재무제표' : y.source)))]
  const typed = from.includes('직접 적음')
  const notes = [`${typed ? '알려 주신 숫자' : `${from.join(' · ')}에 적힌 숫자`}를 그대로 옮겨 견준 것입니다. 만원 아래는 반올림했습니다.`, '세금 · 회계 처리에 관한 것은 담당 세무사님께 확인해 주세요.']
  return { companyName: record.companyName, years: list, heads, rows, lines, asks: asks.slice(0, 4), inner, notes }
}

/** 그 해 결산 이야기를 [보냈어요] — 보낼 안내와 같은 저장 · 되돌리기(noticeSend) */
export function finNotice(record: ClientOpsRecord, s: FinSheet, text: string): OutboundNotice {
  const year = s.years[s.years.length - 1].year
  const id = finNoticeKey(year)
  return { key: `${record.id}|${id}`, kind: 'fin', clientId: record.id, companyName: record.companyName || '(이름 없음)', title: `${year}년 결산 이야기`, text, phone: record.contactPhone ?? '', mark: { type: 'notice', id }, rank: 6 }
}

/** 미팅 대본에 넣을 '결산 이야기' — 달라진 것 셋까지 · 여쭤볼 것 둘까지. 묵은 결산 · 견줄 해가 없으면 빈 목록 */
export function finSay(record: ClientOpsRecord, today: string): string[] {
  const s = buildFinSheet(record)
  if (!s || !finIsRecent(s.years[s.years.length - 1].year, today) || !s.lines.length) return []
  const [a, b] = s.years.slice(-2)
  const peer = peerSay(record, [...s.years].reverse())
  // 여섯 줄까지 — 같은 업종 줄이 들어가면 여쭤볼 것을 하나로
  return [`대표님, ${b.year}년 결산을 ${a.year}년과 견주어 봤습니다.`, ...s.lines.slice(0, 3), ...peer, ...s.asks.slice(0, 2 - peer.length).map((x) => `여쭤볼 것 — ${x}`)]
}

/** D-1117 대본 한 줄 — 같은 업종 중소기업의 영업이익률 · 부채비율. 업종을 정하지 못했으면 없음 */
function peerSay(record: ClientOpsRecord, years: readonly FinYear[]): string[] {
  const { code } = peerPick(record)
  const t = peerFits(record) ? peerOf(code, years) : null
  const two = t?.lines.filter((l) => l.key === 'margin' || l.key === 'debt') ?? []
  return t && two.length ? [`${t.peer.code === 'ALL' ? '' : `${t.peer.label} `}중소기업 전체로 보면 ${two.map((l) => `${josa(l.label, '은/는')} ${l.peer}`).join(', ')}이고, 대표님 회사는 ${two.map((l) => l.mine).join(', ')}입니다(한국은행, ${t.peer.year}년).`] : []
}

export interface FinShift {
  key: string
  label: string
  /** 지난해 숫자로 본 판정 · 올해 숫자로 본 판정 */
  was: string
  is: string
  /** 지금 판정 한 줄 — 판정 말만 바뀌었을 때 */
  headline: string
}

/**
 * 나만 보기 — 결산 숫자만 지난해 것으로 바꿔 같은 판정을 다시 돌려 보고, 달라진 모듈만.
 * 판정 규칙을 따로 쓰지 않는다(부르는 쪽이 맞춤 추천 카드와 같은 함수를 넘긴다). 지난해 모습을 그대로 만들 수 없으면 빈 목록.
 */
export function finShift(record: ClientOpsRecord, judge: (r: ClientOpsRecord) => readonly Pick<Insight, 'key' | 'label' | 'tone' | 'headline'>[], now: string): FinShift[] {
  const years = finYearsOf(record)
  const pair = finPair(years)
  if (!pair || pair.prev.months || pair.cur.months) return []
  let old: ClientOpsRecord = { ...record, customFields: record.customFields.filter((f) => f.label !== finLabel(pair.cur.year)) }
  for (const k of ['revenue', 'operatingProfit', 'netIncome', 'totalAssets', 'totalLiabilities'] as const) {
    const v = pair.prev.values[k]
    // 지난해 숫자를 모르는 칸이 하나라도 있으면 견주지 않는다 — 빈 칸 때문에 판정이 달라진 것처럼 보인다
    if (v === undefined) {
      if (pair.cur.values[k] !== undefined) return []
      continue
    }
    old = withFactValue(old, k, String(v), { source: 'financialStatements', asOf: String(pair.prev.year), now })
  }
  if (finYearsOf(old)[0]?.year !== pair.prev.year) return []
  const was = new Map(judge(old).map((i) => [i.key, i]))
  return judge(record).flatMap((i) => {
    const w = was.get(i.key)
    if (!w) return []
    if (w.tone !== i.tone) return [{ key: i.key, label: i.label, was: INSIGHT_TONE_LABEL[w.tone], is: INSIGHT_TONE_LABEL[i.tone], headline: i.headline }]
    // 정책자금은 판정이 같아도 먼저 갈 기관이 바뀌면 이야기가 달라진다
    return i.key === 'policy-funding' && w.headline !== i.headline ? [{ key: i.key, label: i.label, was: w.headline, is: i.headline, headline: '' }] : []
  })
}

/** 카톡으로 드리는 글 */
export function finKakao(s: FinSheet, who: string, sender: string, peer: PeerTable | null = null): string {
  const [a, b] = s.heads.slice(-2)
  const n = s.heads.length
  const row = (r: FinRow) => `- ${r.label}: ${r.cells[n - 2] || '모름'} → ${r.cells[n - 1] || '모름'}${r.diff && r.diff !== '그대로' ? ` (${r.diff.replace(/\((.*)\)$/, ', $1')})` : ''}`
  const main = s.rows.filter((r) => ['revenue', 'operatingProfit', 'margin', 'netIncome', 'debt'].includes(r.key))
  return [
    `${who ? `${who}, ` : ''}${s.companyName} ${s.years[s.years.length - 1].year}년 결산을 ${s.years[s.years.length - 2].year}년과 견주어 정리했습니다.`,
    '',
    `[${a} → ${b}]`,
    ...main.map(row),
    // D-1117 같은 업종 중소기업의 숫자 — 나란히 놓기만 한다
    ...(peer ? ['', peer.peer.code === 'ALL' ? '[중소기업 전체와 나란히]' : `[같은 업종 중소기업과 나란히 — ${peer.peer.label}]`, ...peer.lines.map((l) => `- ${l.label}: 우리 회사 ${l.mine} · ${peer.peer.code === 'ALL' ? '중소기업 전체' : '같은 업종'} ${l.peer}`)] : []),
    ...(s.lines.length ? ['', '[달라진 것]', ...s.lines.map((l) => `- ${l}`)] : []),
    ...(s.asks.length ? ['', '[만나서 여쭤볼 것]', ...s.asks.map((l) => `- ${l}`)] : []),
    '',
    s.notes[1],
    ...(peer ? [peerNote(peer)] : []),
    ...(sender ? ['', sender] : []),
  ].join('\n')
}
