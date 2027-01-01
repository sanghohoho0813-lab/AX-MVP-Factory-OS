/**
 * 소상공인 정책자금 2027년 공고에 이 업체를 대어 본다 — 진단 화면 · 맞춤 추천 카드 · 공고 화면 · 말이 같이 쓰는 함수 하나(중진공 `kosme/judge` 와 같은 꼴).
 *
 * 진단에 넣은 답(`Profile`)만 읽는다. 공고에 있는 것만 말한다: 한도는 '공고 한도' 이고 평가를 통과한다는 뜻이 아니다.
 * 신용점수 구간 · 대출 금리 · 재창업처럼 진단 칸으로 확인되지 않는 조건은 막지 않고 '확인' 으로 남긴다. 기준표는 `notice2027.ts`. 순수 함수 · 규칙 계산이다.
 */
import type { Profile } from '../engine/knowledgeEngine'
import type { ClientOpsRecord } from '../../../types/clientOps'
import { smallBizLimitOf, smallBizStatus } from '../engine/eligibility'
import { batchimOf, josa } from '../../../lib/josa'
import { placeOf } from '../../../services/grants/grantMatch'
import { excludedIn, type KosmeStop } from '../kosme/judge'
import { afterHalfYear } from '../kosme/history'
import { depositsOf } from '../../../services/grants/deposits'
import { SEMAS_EXCLUDED, SEMAS_FUNDS, SEMAS_INTEREST_WHEN, SEMAS_OFFICES, SEMAS_TOTAL_LIMIT, SEMAS_YEAR, type SemasFund, type SemasFundKey } from './notice2027'

export interface SemasFit {
  fund: SemasFund
  /** fit = 아는 조건은 맞음 · maybe = 하나를 확인하면 */
  state: 'fit' | 'maybe'
  why: string
}

export interface SemasJudgement {
  /** open = 낼 수 있는 자금이 보임 · check = 확인할 것이 먼저 · closed = 공고의 제한에 걸림 · none = 소상공인이 아님(말하지 않는다) */
  state: 'open' | 'check' | 'closed' | 'none'
  line: string
  stops: KosmeStop[]
  checks: string[]
  fits: SemasFit[]
  limit: string
}

/** 공고의 신용점수 기준(NICE) — 신용취약 839점 이하(8쪽) · 대환 919점 이하(10쪽) */
const WEAK_MAX = 839
const SWAP_MAX = 919

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`

export function judgeSemas(p: Profile): SemasJudgement {
  const i = p.input
  const stops: KosmeStop[] = []
  /** 먼저 확인해야 하는 것 — 이것이 있으면 '조건에 맞아요' 라고 하지 않는다 */
  const holds: string[] = []
  const checks: string[] = []
  const fits: SemasFit[] = []
  const limit = SEMAS_TOTAL_LIMIT
  const unknown = !!i.employeesAssumed && i.employeesAssumed === i.employees
  const small = unknown ? 'unsure' : smallBizStatus(p)
  if (small === 'no') return { state: 'none', line: '', stops, checks, fits, limit }
  const bonus = (i.bonusItems ?? []).filter((b) => b !== '없음')

  /* ── 막히는 것 (4 ~ 5쪽) ── */
  const ex = excludedIn(SEMAS_EXCLUDED, i.industry)
  if (ex) {
    if (ex.sure) stops.push({ rule: '⑥', text: `${josa(ex.rule.label, '은/는')} 소상공인 정책자금에서 빠지는 업종이에요`, except: ex.rule.except })
    else checks.push(`주된 업종이 ${ex.rule.label}${batchimOf(ex.rule.label) === 'none' ? '면' : '이면'} 소상공인 자금도 안 돼요 — 매출이 가장 큰 업종부터 확인`)
  }
  else if (/중개|공인중개|분양대행/.test(i.industry) && /부동산|공인|분양/.test(i.industry)) checks.push('부동산 중개 · 분양대행은 한곳에서 6개월 넘게 이어서 한 곳만 돼요 — 개업한 날 확인')
  if (i.taxArrears === '있음') stops.push({ rule: '①', text: '세금을 체납 중이면 신청할 수 없어요', except: '모두 내면 신청할 수 있고, 압류 · 매각 유예를 받았으면 소진공에 바로 내는 자금만 돼요' })
  if (i.debtRelief === '파산' || i.debtRelief === '회생' || i.debtRelief === '신용회복') holds.push(`${i.debtRelief === '신용회복' ? '신용회복 · 채무조정' : i.debtRelief} 정보가 신용정보원에 남아 있으면 신청할 수 없어요 — 지금 남아 있는지 확인`)
  if (i.recentDelinquency === '있음') holds.push('연체 · 대위변제 정보가 신용정보원에 남아 있으면 신청할 수 없어요 — 지금 남아 있는지 확인')
  const ask = small === 'unsure'
  if (ask) {
    const base = smallBizLimitOf(p)
    checks.push(`직원 수 확인 — 소상공인(상시 직원 ${base === 10 ? '10명' : base === 5 ? '5명' : '5명 · 건설 · 운수는 10명'} 미만)이면 돼요`)
  }

  /* ── 맞는 자금 ── */
  const add = (key: SemasFundKey, state: SemasFit['state'], why: string) => fits.push({ fund: SEMAS_FUNDS[key], state: ask ? 'maybe' : state, why })
  const band = i.creditBand ?? '미확인'
  const down = i.revenueTrend3y === '감소' || i.thisYearTrend === '감소'
  // '전년 대비 매출액 또는 고용인원'(6쪽) — 3년 흐름이 늘었어도 올해 줄었다고 적혀 있으면 단정하지 않는다 · 영업이익은 공고에 없다
  const up = i.strengths.includes('고용증가') || i.thisYearTrend === '전년보다 증가' || (i.revenueTrend3y === '증가' && i.thisYearTrend !== '감소')
  const profitOnly = bonus.includes('매출 또는 영업이익 10% 이상 증가')
  const fresh = i.years === '1년 미만'
  // ① 성장촉진 — 지난해와 견줄 매출이 있어야 한다(개업일 요건은 안내자료에서 정한다 — 확인)
  if (bonus.includes('사회적기업')) add('growth', 'fit', '사회적기업')
  else if (!fresh && up) add('growth', 'fit', '지난해보다 매출 · 직원이 늘었어요')
  else if (!fresh && (!down || profitOnly || i.revenueTrend3y === '증가')) add('growth', 'maybe', profitOnly ? '지난해보다 매출이나 직원이 늘었으면(영업이익은 안 봐요)' : '지난해보다 매출이나 직원이 늘었으면')
  // ② 신용취약 — 839점 이하(점수를 알면 그 점수로 · 구간만 알면 800점대는 확인)
  const nice = typeof i.niceScore === 'number' && i.niceScore > 0 ? i.niceScore : null
  if (nice !== null) {
    if (nice <= WEAK_MAX) add('weak', fresh ? 'maybe' : 'fit', fresh ? `신용점수 ${nice}점 · 문 연 지 90일이 됐으면` : `신용점수 ${nice}점(839점 이하)`)
  } else if (band === '700점대' || band === '600점대' || band === '600점 미만') add('weak', fresh ? 'maybe' : 'fit', fresh ? '신용점수 839점 이하 · 문 연 지 90일이 됐으면' : '신용점수 839점 이하')
  else if (band === '800점대') add('weak', 'maybe', '대표 신용점수(NICE)가 839점 이하면')
  else if (band === '미확인' && i.credit !== '우수') add('weak', 'maybe', '대표 신용점수(NICE)가 839점 이하면')
  // ③ 대환 — 7% 이상 대출이 있는지는 대출 표를 봐야 안다
  if ((i.workingCapitalUse === '고금리 대환' || i.secondFinance === '많음' || i.secondFinance === '일부 있음') && (nice === null || nice <= SWAP_MAX)) add('swap', 'maybe', nice === null && band === '900점 이상' ? '7% 이상 대출이 있고 신용점수가 919점 이하면' : '2025년까지 받은 7% 이상 대출이면')
  // ④ 일시적경영애로 — 15% 이상 줄었는지
  if (down) add('hard', 'maybe', '매출이 15% 이상 줄었으면')
  // ⑤ 재도전 — 채무조정을 갚는 중이거나 다시 연 대표
  if (i.debtRelief === '신용회복' || i.debtRelief === '회생' || i.debtRelief === '파산') add('again', 'maybe', '채무조정을 6번 이상 밀리지 않고 갚고(또는 3년 안에 다 갚고) 1년 안에 재창업교육을 들었거나, 문을 닫았다가 다시 연 지 7년이 안 됐으면')
  add('interest', 'maybe', `${SEMAS_INTEREST_WHEN} 뒤 은행에서`)
  if (fits.some((f) => f.fund.key === 'weak' && f.state === 'fit')) checks.push('신용관리교육(소상공인지식배움터)을 먼저 들어야 신청돼요')
  if (fits.some((f) => f.fund.key === 'growth' && f.state === 'fit')) checks.push('성장촉진자금은 개업일 조건이 따로 있어요 — 1월 신청 안내자료에서 확인')

  checks.unshift(...holds)
  const state: SemasJudgement['state'] = stops.length ? 'closed' : !holds.length && fits.some((f) => f.state === 'fit') ? 'open' : 'check'
  const first = fits.filter((f) => f.fund.key !== 'interest')
  const names = first.filter((f) => f.state === 'fit').slice(0, 2).map((f) => f.fund.name)
  const line =
    state === 'closed'
      ? /소상공인/.test(stops[0].text) ? stops[0].text : `소상공인 자금 — ${stops[0].text}`
      : state === 'open'
        ? `${names.join(' · ')} 조건에 맞아요`
        : `소상공인 자금 — ${holds[0] ? holds[0] : ask ? checks[checks.length - 1] : first[0] ? `${josa(first[0].fund.name, '은/는')} ${first[0].why}` : `${SEMAS_FUNDS.interest.name}을 기다려요(${SEMAS_INTEREST_WHEN})`}`
  return { state, line, stops, checks, fits: fits.slice(0, 5), limit }
}

/** 기준표가 맞는 해인가 — 다음 해에는 이 표로 말하지 않는다 */
export const semasInYear = (today: string): boolean => today >= '2026-12-29' && today.slice(0, 4) <= String(SEMAS_YEAR)

/** 주소 → 맡는 지역센터(시 · 군 · 구를 모르면 []) */
export function semasOfficesOf(address: string | undefined): string[] {
  const { sido, city, sidoAlt } = placeOf(String(address ?? ''))
  if (!sido) return []
  const sidos = [sido, sidoAlt].filter(Boolean)
  return SEMAS_OFFICES.filter((o) => sidos.includes(o.sido) && (!o.areas || (!!city && o.areas.split(' ').includes(city)))).map((o) => o.name)
}

/** 접수하는 날 한마디 — '1/11부터' · 열린 지 열흘 안이면 '1/11에 열렸어요' · 그 뒤로는 '' (예산이 남았는지 우리는 모른다) · 이자 지원은 '3월 공고' */
export function semasOpenText(fund: SemasFund, today: string): string {
  if (!fund.opensOn) return SEMAS_INTEREST_WHEN
  if (today < fund.opensOn) return `${md(fund.opensOn)}부터`
  const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${fund.opensOn}T00:00:00Z`)) / 86_400_000)
  return days <= 10 ? `${md(fund.opensOn)}에 열렸어요` : ''
}

/** 맞는 자금 가운데 가장 먼저 열리는 것 */
export function semasFirstOpen(j: SemasJudgement, today: string): { fund: SemasFund; when: string } | null {
  const fit = j.fits.filter((f) => f.state === 'fit' && f.fund.opensOn).sort((a, b) => a.fund.opensOn.localeCompare(b.fund.opensOn))
  const next = fit.find((f) => today <= f.fund.opensOn) ?? fit[fit.length - 1]
  return next ? { fund: next.fund, when: semasOpenText(next.fund, today) } : null
}

/** 오늘 '먼저 제안할 것' 의 왜 지금 — 접수가 열리기 전 ~ 열린 지 열흘. 그때가 아니면 '' */
export function semasNowText(j: SemasJudgement, today: string): string {
  if (j.state !== 'open') return ''
  const first = semasFirstOpen(j, today)
  return first?.when ? `${first.fund.name} 접수 ${first.when}` : ''
}

const SEMAS = /소진공|소상공인\s*시장\s*진흥|소상공인\s*정책자금|성장촉진자금|신용취약|재도전특별/
/** ⑦ 지원 횟수에 넣지 않는 자금(4쪽) — 경영안정 · 위기대응 자금 */
const NOT_COUNTED = /신용\s*취약|재도전|대환|재해|경영\s*애로|경영\s*안정|긴급/
const day10 = (v: string | null | undefined): string => (/^\d{4}-\d{2}-\d{2}/.test(String(v ?? '')) ? String(v).slice(0, 10) : '')

/**
 * 지난 신청 → 확인할 것. ⑧ 같은 자금은 결과(승인 · 부결)가 나온 지 6개월이 지나야 한다(해가 바뀌어도 — 2026년 공고에 있던 '같은 해' 가 빠졌다).
 * 소진공에 바로 내는 자금만의 제한이라, 은행에서 받은 것인지는 사람이 본다.
 * ⑦ 최근 5년 안에 3번 이상 받았으면 예외(시설자금 · 밀리지 않고 갚은 곳은 한 번 더)에 들어야 한다.
 */
export function semasWait(record: Pick<ClientOpsRecord, 'fundingApplications'> | null | undefined, today: string): string {
  const mine = (record?.fundingApplications ?? []).filter((a) => !a.noticeId && SEMAS.test(`${a.programName} ${a.institution ?? ''}`))
  const from = `${Number(today.slice(0, 4)) - 5}${today.slice(4)}`
  const paid = mine.filter((a) => !NOT_COUNTED.test(a.programName) && depositsOf(a).some((d) => d.on >= from && d.on <= today)).length
  const often = paid >= 3 ? `최근 5년 안에 소상공인 자금을 ${paid}번 받았어요 — 3번 이상이면 시설자금이거나 밀리지 않고 갚은 곳만 한 번 더 돼요` : ''
  const last = mine
    .filter((a) => day10(a.resultAt) && day10(a.resultAt) <= today)
    .sort((x, y) => day10(y.resultAt).localeCompare(day10(x.resultAt)))[0]
  if (!last) return often
  const on = day10(last.resultAt)
  const free = afterHalfYear(on)
  if (free <= today) return often
  return `${md(on)}에 소상공인 자금 결과가 나왔어요 — 같은 자금은 ${md(free)}부터 다시 낼 수 있어요(은행에서 받는 자금은 상관없어요)`
}
