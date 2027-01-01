/**
 * 중진공 정책자금 2027년 공고에 이 업체를 대어 본다 — 진단 화면 · 맞춤 추천 카드 · 추천 기관 순서가 같이 쓰는 함수 하나.
 *
 * 진단에 넣은 답(`Profile`)만 읽는다 — 업체 기록을 따로 읽지 않는다(카드와 화면이 다른 말을 하지 않게). 맡는 지부는 주소로 따로(`kosmeOfficesOf`).
 * 공고에 있는 것만 말한다: 한도는 '공고 한도' 이지 받는 금액이 아니고, 평가(기술성 · 사업성)를 통과한다는 뜻도 아니다.
 * 모르는 것은 막지 않고 '확인' 으로 남긴다. 기준표는 `notice2027.ts`. 순수 함수 · 규칙 계산이다.
 */
import type { Profile } from '../engine/knowledgeEngine'
import { smallBizLimitOf, smallBizStatus } from '../engine/eligibility'
import { batchimOf, josa } from '../../../lib/josa'
import { placeOf } from '../../../services/grants/grantMatch'
import { DEBT_RATIO_NO_EQUITY, KOSME_DEBT_MANUFACTURING, KOSME_DEBT_MANUFACTURING_MAX, KOSME_DEBT_MANUFACTURING_MIN, KOSME_DEBT_OTHERS, KOSME_EXCLUDED, KOSME_FIRST_ROUNDS, KOSME_FUNDS, KOSME_OFFICES, KOSME_OFFICE_TOWNS, KOSME_YEAR, type DebtLimit, type ExcludedIndustry, type KosmeFund, type KosmeFundKey, type KosmeRound } from './notice2027'

export interface KosmeFit {
  fund: KosmeFund
  /** fit = 아는 조건은 맞음 · maybe = 하나를 확인하면 */
  state: 'fit' | 'maybe'
  why: string
}

export interface KosmeStop {
  text: string
  /** 공고의 융자제한 번호 */
  rule: string
  /** 그래도 되는 길(공고의 예외) */
  except?: string
}

export interface KosmeJudgement {
  /** open = 낼 수 있는 자금이 보임 · check = 확인할 것이 먼저 · closed = 공고의 제한에 걸림 */
  state: 'open' | 'check' | 'closed'
  /** 카드 · 화면이 같이 쓰는 한 줄 */
  line: string
  stops: KosmeStop[]
  checks: string[]
  fits: KosmeFit[]
  /** 한도 · 금리를 더 좋게 하는 것 */
  boosts: string[]
  limit: string
}

const flat = (s: string | null | undefined) => String(s ?? '').replace(/[\s·・/,()㈜]/g, '').toLowerCase()
const hit = (text: string, words: readonly string[]) => words.some((w) => text.includes(w.toLowerCase()))

/** 업종 글이 융자제외 업종인가 — 여러 업종이 적혀 있으면(제조 · 도소매 …) 주된 업종을 모르므로 단정하지 않는다 */
export const kosmeExcluded = (industry: string) => excludedIn(KOSME_EXCLUDED, industry)

/** 공고의 제외 업종 표(중진공 · 소상공인)에 대어 본다 */
export function excludedIn(list: readonly ExcludedIndustry[], industry: string): { rule: ExcludedIndustry; sure: boolean } | null {
  const text = flat(industry)
  if (!text) return null
  for (const rule of list) {
    if (!hit(text, rule.words)) continue
    if (rule.allow && hit(text, rule.allow)) continue
    const OTHER = ['태양광', '제조', '제작', '소프트웨어', '플랫폼', '앱개발', '연구개발', '컨설팅', '프로그램', '디자인', '도소매', '도매', '유통', '음식', '숙박', '운송', '엔지니어링', '설계', '광고', '간판', '장비', '자재', '용품', '의자']
    return { rule, sure: !hit(text, OTHER.filter((w) => !rule.words.some((x) => x.includes(w)))) }
  }
  return null
}

/**
 * 이 업종 글에 걸리는 제한 부채비율(별표 6) — 세부 코드가 있으면 그 기준이 먼저다(공고 45쪽). 어느 코드인지는 글로 단정하지 못하므로 걸리는 것을 모두 낸다([] = 모름).
 * 넘는다고 말하는 것은 걸린 기준을 **모두** 넘을 때만이고, 하나라도 넘으면 '확인' 이다.
 */
export function kosmeDebtLimits(industry: string, manufacturing: boolean): DebtLimit[] {
  const text = flat(industry)
  if (!text) return []
  // 빌려주는 일은 무엇을 빌려주든 임대 서비스업 — '건설기계 임대' 를 건설업 · 기계 제조로 보지 않는다
  if (/임대|렌탈|대여/.test(text) && !/제조|제작|생산/.test(text)) return KOSME_DEBT_OTHERS.filter((d) => d.words.includes('임대'))
  if (!manufacturing) return KOSME_DEBT_OTHERS.filter((d) => hit(text, d.words))
  // 산업용 기계 · 장비 수리업은 제조업 안의 따로 있는 코드(C34)
  if (/수리|정비/.test(text) && /기계|장비|설비/.test(text) && !/제조|제작|생산/.test(text)) return KOSME_DEBT_MANUFACTURING.filter((d) => d.words.includes('장비수리'))
  return KOSME_DEBT_MANUFACTURING.filter((d) => hit(text, d.words))
}

/** 주소 → 맡는 중진공 지역본부 · 지부 */
export function kosmeOfficesOf(address: string | undefined): string[] {
  const { sido, city, sidoAlt } = placeOf(String(address ?? ''))
  if (!sido) return []
  const town = KOSME_OFFICE_TOWNS.find((t) => t.city === city && t.towns.some((x) => String(address).includes(x)))
  if (town) return [town.name]
  const sidos = [sido, sidoAlt].filter(Boolean)
  const out = KOSME_OFFICES.filter((o) => sidos.includes(o.sido) && (o.areas.length === 0 ? !sidoAlt : !!city && o.areas.includes(city))).map((o) => o.name)
  return [...new Set(out)]
}

const BELOW7 = ['1년 미만', '1~3년', '3~7년']
/** 만드는 회사인지 또렷한 글 — 이 낱말이 없고 파는 · 설계하는 말이 섞여 있으면 사업자등록증의 업태를 봐야 안다 */
const MAKES = /제조|제작|생산|공장|금형|주조|도금|사출|임가공/
const NOT_MAKES = /유통|도매|도소매|소매|판매|무역|설계|수리|정비|임대|렌탈|대여/
/** '제조면' · '제조업이면' */
const ifOf = (w: string) => (batchimOf(w) === 'none' ? '면' : '이면')
const pct = (n: number) => `${Math.round(n).toLocaleString('ko-KR')}%`

/** 직원 수를 몰라 기본값으로 센 진단인가(그 칸을 사람이 바꿨으면 아니다) */
const headcountUnknown = (p: Profile) => !!p.input.employeesAssumed && p.input.employeesAssumed === p.input.employees

export function judgeKosme(p: Profile): KosmeJudgement {
  const i = p.input
  const stops: KosmeStop[] = []
  /** 먼저 확인해야 하는 것 — 이것이 있으면 '조건에 맞아요' 라고 하지 않는다 */
  const holds: string[] = []
  const checks: string[] = []
  const fits: KosmeFit[] = []
  const boosts: string[] = []
  const bonus = (i.bonusItems ?? []).filter((b) => b !== '없음')
  const women = bonus.includes('여성기업')
  const social = bonus.includes('사회적기업')
  const young7 = BELOW7.includes(i.years)
  const making = p.hasManufacturing
  const knowledge = p.industryCategory === 'IT/지식서비스'

  /* ── 막히는 것 (7 ~ 11쪽) ── */
  const ex = kosmeExcluded(i.industry)
  if (ex && !(ex.rule.label === '보건업' && social)) {
    if (ex.sure) stops.push({ rule: '⑤', text: `${josa(ex.rule.label, '은/는')} 중진공 정책자금에서 빠지는 업종이에요`, except: ex.rule.except })
    else checks.push(`주된 업종이 ${ex.rule.label}${ifOf(ex.rule.label)} 중진공은 안 돼요 — 매출이 가장 큰 업종부터 확인`)
  } else if (/학원|교습/.test(i.industry) && !/외국어|어학|미술|음악|체육|태권도|무용|직업|코딩|컴퓨터/.test(i.industry)) checks.push('입시 · 교과 학원이면 중진공은 안 돼요 — 가르치는 과목 확인')
  if (i.taxArrears === '있음') stops.push({ rule: '③', text: '세금을 체납 중이면 신청할 수 없어요', except: '모두 내고 납세증명서를 받으면 신청할 수 있어요 · 압류 · 매각 유예를 받았으면 구조개선 · 재창업융자는 볼 수 있어요' })
  if (i.debtRelief === '파산' || i.debtRelief === '회생') stops.push({ rule: '④', text: `${i.debtRelief} 정보가 신용정보원에 남아 있으면 신청할 수 없어요`, except: i.debtRelief === '회생' ? '회생계획을 정상 이행 중이면 구조개선융자를 알아볼 수 있어요' : '면책 뒤 다시 세운 회사면 재창업융자를 알아볼 수 있어요' })
  if (i.debtRelief === '신용회복') holds.push('신용회복 · 채무조정 정보가 신용정보원에 남아 있으면 신청이 막힐 수 있어요 — 지금 남아 있는지 확인')
  if (i.recentDelinquency === '있음') holds.push('연체 · 대위변제 정보가 신용정보원에 남아 있으면 신청할 수 없어요 — 지금 남아 있는지 확인')

  // ⑨ 소상공인 — 제조업 · 사회적경제기업은 예외, IT 는 혁신성장분야면 예외, 수출기업융자는 소상공인도 됨
  const unknown = headcountUnknown(p)
  const small = unknown ? 'unsure' : smallBizStatus(p)
  const base = smallBizLimitOf(p)
  let smallCheck = ''
  const makeUnsure = making && i.actualBusiness !== '제조' && !i.strengths.includes('제조업') && !MAKES.test(i.industry) && NOT_MAKES.test(i.industry)
  if (small !== 'no' && makeUnsure && !social) {
    smallCheck = '소상공인이면 만드는 회사(제조업)여야 해요 — 사업자등록증의 업태가 제조업인지 확인'
    checks.push(smallCheck)
  } else if (small !== 'no' && !making && !social) {
    const who = `소상공인(상시 직원 ${base === 10 ? '10명' : base === 5 ? '5명' : '5명 · 건설 · 운수는 10명'} 미만)`
    if (small === 'unsure') {
      smallCheck = `직원 수 확인 — ${who}이면 중진공 대신 소상공인 자금이에요`
      checks.push(smallCheck)
    } else if (knowledge) {
      smallCheck = '소상공인이라 혁신성장 · 초격차 · 신산업 분야여야 해요 — 중진공 공고 참고자료에서 품목 확인'
      checks.push(smallCheck)
    } else if (!p.hasExport) stops.push({ rule: '⑨', text: `${who}은 중진공 대상이 아니에요 — 소상공인 자금으로`, except: `수출 실적이 있으면 수출기업융자 · 혁신성장 · 초격차 · 신산업 분야면 창업 자금${p.isYouth && young7 ? ' · 지역주력 · 뿌리 · 소재부품장비 분야여도 청년전용창업자금' : ''}은 신청할 수 있어요` })
  }
  const smallOnlyExport = small === 'yes' && !making && !social && !knowledge && p.hasExport

  // ⑩ 업종별 부채비율 — 업력 7년 미만은 보지 않는다 · 긴급경영안정 · 사업전환 · 구조개선은 이 기준을 보지 않는다(21 · 22 · 27쪽)
  const ratio = typeof i.debtRatioPct === 'number' && Number.isFinite(i.debtRatioPct) ? i.debtRatioPct : null
  const down = i.revenueTrend3y === '감소' || i.thisYearTrend === '감소'
  let debtOver = ''
  if (ratio !== null && !young7) {
    const lims = kosmeDebtLimits(i.industry, making)
    const top = lims.reduce<DebtLimit | null>((m, d) => (!m || d.max > m.max ? d : m), null)
    const low = lims.reduce<DebtLimit | null>((m, d) => (!m || d.max < m.max ? d : m), null)
    const simple = !p.isCorp ? '개인사업자가 간편장부 대상이면 이 기준을 보지 않아요' : undefined
    const over = (text: string, except: string) => {
      if (simple) checks.push(`${text} ${simple}`)
      else if (down && !smallOnlyExport) debtOver = text
      else stops.push({ rule: '⑩', text: text.replace(/\.$/, ''), except: `${except} · 긴급경영안정 · 사업전환융자는 부채비율을 보지 않아요` })
    }
    const ceiling = top?.max ?? (making ? KOSME_DEBT_MANUFACTURING_MAX : 500)
    if (ratio >= DEBT_RATIO_NO_EQUITY) over(simple ? '자본잠식(자산보다 부채가 많음)이면 부채비율 제한에 걸려요.' : '자본잠식(자산보다 부채가 많음)이라 부채비율 제한에 걸려요', '증자 · 부채 정리로 자본을 되살린 재무제표가 나오면 다시 볼 수 있어요')
    // 부채비율은 '지난 결산' 기준이고, 시설 · R&D 투자분은 빼 주는 예외가 있다
    else if (ratio > ceiling) over(`부채비율 ${pct(ratio)} — ${top ? `${top.label} 기준 ${top.max}%` : '가장 높은 업종 기준 500%'}를 넘어요${simple ? '.' : ''}`, '시설 투자 · 연구개발 투자분은 빼고 셀 수 있어요(공고 9쪽)')
    else if (low && ratio > low.max) (simple ? checks : holds).push(`부채비율 ${pct(ratio)} — ${low.label}${ifOf(low.label)} 기준 ${low.max}%를 넘어요. 업종 코드부터 확인${simple ? ` · ${simple}` : ''}`)
    else if (!low && ratio > (making ? KOSME_DEBT_MANUFACTURING_MIN : 300)) checks.push(`부채비율 ${pct(ratio)} — 세부 업종마다 기준이 달라요(${making ? '제조업 약 212 ~ 500%' : '약 314 ~ 500%'}) · 공고 별표 6에서 확인`)
  }
  // ⑪ 한계기업 — 업력 5년 초과 + (2년 연속 적자 · 전액 잠식 / 3년 연속 이자보상 1.0 미만 — 이자가 없어도 영업손실이면)
  // 업력 5년이 안 된 회사는 보지 않는다 · 두 해 · 세 해 결산을 알면(D-1104) 아는 대로 — 해당하면 막힘, 아니면 묻지 않는다
  if ((!young7 || i.years === '3~7년') && i.over5Years !== false) {
    const sure5 = !young7 || i.over5Years === true
    const five = sure5 ? '' : '업력이 5년을 넘었고 '
    const noEquity = ratio !== null && ratio >= DEBT_RATIO_NO_EQUITY
    const limit = (text: string) => {
      if (sure5) stops.push({ rule: '⑪', text, except: '공고의 성과창출기업이면 별도 평가로 볼 수 있어요 — 관할 지부에 확인' })
      else holds.push(`${text} — 업력이 5년을 넘었으면 신청이 제한돼요`)
    }
    const lossLimit = i.lossTwoYears === true && noEquity
    if (lossLimit) limit('2년 연속 적자에 자본이 모두 잠식돼 한계기업 제한에 걸려요')
    if (i.lowCoverage3y === true) limit('3년 연속 번 돈(영업이익)으로 이자를 다 내지 못해 한계기업 제한에 걸려요')
    // 아직 모르는 것만 묻는다 — 자본이 남아 있는 것을 알면 '전액 잠식' 은 묻지 않는다
    const askLoss = i.lossTwoYears !== false && !lossLimit && i.netProfit === '적자' && (ratio === null || noEquity)
    const askCover = i.lowCoverage3y === undefined && (i.netProfit === '적자' || i.interestCoverage === '낮음')
    const state = i.netProfit === '적자' ? '적자예요' : '번 돈으로 이자를 내기 빠듯해요'
    if (askLoss && noEquity) holds.push(`적자에 자본잠식이에요 — ${five}2년 연속 적자면 신청이 제한돼요. 지난해 결산부터 확인`)
    else if (askLoss && askCover) checks.push(`${state} — ${five}2년 연속 적자에 자본이 모두 잠식됐거나, 3년 연속 이자를 못 벌었으면 신청이 제한돼요`)
    else if (askLoss) checks.push(`${state} — ${five}2년 연속 적자에 자본이 모두 잠식됐으면 신청이 제한돼요. 자산 · 부채부터 확인`)
    else if (askCover && !lossLimit) checks.push(`${state} — ${five}3년 연속 이자를 못 벌었으면(영업손실 포함) 신청이 제한돼요. 앞선 두 해 결산부터 확인`)
  }

  /* ── 맞는 자금 ── */
  const add = (key: KosmeFundKey, state: KosmeFit['state'], why: string) => fits.push({ fund: KOSME_FUNDS[key], state, why })
  const smallMaybe = !!smallCheck
  if (!smallOnlyExport) {
    if (young7) {
      if (p.isYouth) add('youth', smallMaybe ? 'maybe' : 'fit', '대표가 만 39세 이하 · 업력 7년 미만')
      else if ((i.ceoAge ?? '미확인') === '미확인' && !stops.length) checks.push('대표가 만 39세 이하면 청년전용창업자금(연 2.5% 고정)도 볼 수 있어요')
      add('startup', smallMaybe ? 'maybe' : 'fit', '업력 7년 미만')
    }
    const tech = [p.hasPatent ? '특허' : '', p.hasLab ? '기업부설연구소' : '', p.hasVenture ? '벤처기업' : '', bonus.includes('이노비즈') ? '이노비즈' : '', bonus.includes('메인비즈') ? '메인비즈' : '', bonus.includes('정부 R&D 성공') ? '정부 R&D' : ''].filter(Boolean)
    if (tech.length) add('tech', smallMaybe ? 'maybe' : 'fit', `${tech.slice(0, 2).join(' · ')} 기술 — 제품을 낸 지 3년이 안 된 것`)
    if (p.hasExport) add('export', 'fit', '최근 1년 수출 실적')
    if (!young7) {
      if (social && !p.facilityIntent) add('growth', smallMaybe ? 'maybe' : 'fit', '업력 7년 이상 사회적경제기업 — 운전자금도')
      else if (p.facilityIntent) {
        add('growth', smallMaybe ? 'maybe' : 'fit', '업력 7년 이상 · 시설 투자')
        if (making) add('smart', 'maybe', '스마트공장 사업 참여 · 자동화 시설이면')
      } else add('growth', 'maybe', knowledge ? '지식서비스산업이면 운전자금도 — 아니면 시설 투자가 있을 때' : '시설 투자가 있을 때(운전자금만은 안 나와요)')
    } else if (p.facilityIntent && making) add('smart', 'maybe', '스마트공장 사업 참여 · 자동화 시설이면')
    if (down) add('emergency', 'maybe', '매출 · 영업이익이 10% 이상 줄었고 공고의 사유가 있으면(환율 · 보호무역 피해는 줄어든 크기를 안 봐요)')
    if (!p.lowCredit && (tech.length > 0 || p.hasExport || (!young7 && p.facilityIntent))) add('subsidy', 'maybe', '은행 대출이 되면 이자를 덜어 줘요')
  } else add('export', 'fit', '최근 1년 수출 실적 — 소상공인도 됨')
  if (!young7 && knowledge && !smallOnlyExport) checks.push('신산업 창업분야면 업력 10년까지 창업기업지원융자도 볼 수 있어요')
  if (young7 && p.isCorp) checks.push('개인사업자였다가 법인으로 바꾼 회사면 업력은 개인사업을 시작한 날부터 세요')
  if (!young7 && !p.facilityIntent && !knowledge && !social && !fits.some((f) => f.state === 'fit')) checks.push('업력 7년이 넘어 운전자금만은 안 나와요 — 시설 투자 계획이나 특허 · 연구소 같은 기술이 있는지부터')

  /* ── 한도 · 금리를 더 좋게 ── */
  // 고정금리인 청년전용창업자금에는 우대금리가 붙지 않는다(43쪽)
  const fixed = fits.some((f) => f.fund.key === 'youth') ? '(고정금리인 청년전용창업자금은 빼고)' : ''
  if (women) boosts.push(`여성기업 — 금리 −0.1%p${fixed} · 운전자금 한 해 10억 원까지`)
  if (social) boosts.push(`사회적경제기업 — 금리 −0.1%p${fixed}`)
  if (p.facilityIntent) boosts.push(`시설자금 — 금리 −0.3%p${fixed}`)
  const limit = women || social ? '대출 잔액과 더해 100억 원까지' : '대출 잔액과 더해 60억 원까지(지방은 70억 원)'

  // 부채비율만 걸렸고 매출이 줄어든 곳 — 부채비율을 보지 않는 긴급경영안정융자 하나만 남는다
  if (debtOver) {
    holds.unshift(`${debtOver} — 이 기준을 안 보는 긴급경영안정융자만 볼 수 있어요`)
    fits.splice(0, fits.length, ...fits.filter((f) => f.fund.key === 'emergency'))
    boosts.length = 0
  }
  checks.unshift(...holds)
  const state: KosmeJudgement['state'] = stops.length ? 'closed' : !holds.length && fits.some((f) => f.state === 'fit') ? 'open' : 'check'
  const names = (fits.some((f) => f.state === 'fit') ? fits.filter((f) => f.state === 'fit') : fits).slice(0, 2).map((f) => f.fund.name)
  const line =
    state === 'closed'
      ? /중진공/.test(stops[0].text) ? stops[0].text : `중진공 — ${stops[0].text}`
      : state === 'open'
        ? `중진공 ${names.join(' · ')} 조건에 맞아요`
        : `중진공 — ${checks[0] ?? (names.length ? `${josa(names[0], '은/는')} ${fits[0].why}` : '맞는 자금을 더 확인')}`
  return { state, line, stops, checks, fits: fits.slice(0, 5), boosts, limit }
}

/** 기준표가 맞는 해인가 — 다음 해에는 이 표로 말하지 않는다 */
export const kosmeInYear = (today: string): boolean => today >= '2026-12-22' && today.slice(0, 4) <= String(KOSME_YEAR)

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`
const { land: LAND, metro: METRO } = KOSME_FIRST_ROUNDS

/** 이 회사의 첫 신청 날 — 경기 · 인천은 1/6 ~ 7, 나머지는 1/4 ~ 5. 주소를 모르면(경기 광주 ↔ 광주광역시도) null */
export function kosmeRoundOf(address: string | undefined): KosmeRound | null {
  const { sido, sidoAlt } = placeOf(String(address ?? ''))
  if (!sido) return null
  const of = (s: string) => (s === '경기' || s === '인천' ? METRO : LAND)
  return sidoAlt && of(sidoAlt) !== of(sido) ? null : of(sido)
}

/** 그 신청의 남은 말 — '1/4 ~ 1/5' · 열려 있으면 '1/5까지' · 지났으면 '' */
function spanText(r: KosmeRound, today: string): string {
  if (today > r.to) return ''
  return today < r.from ? `${md(r.from)} ~ ${md(r.to)}` : `${md(r.to)}까지`
}

/** 표 · 목록의 첫 신청 날(짧게) — 지났거나 주소를 모르면 '' */
export function kosmeRoundShort(address: string | undefined, today: string): string {
  const r = kosmeRoundOf(address)
  return r ? spanText(r, today) : ''
}

/** '올해 첫 신청은 1/4 ~ 1/5' — 첫 신청이 끝나기 전에만(회사가 있는 곳의 날 · 주소를 모르면 둘 다) · 끝난 뒤에는 '' */
export function kosmeOpensText(today: string, address = ''): string {
  const r = kosmeRoundOf(address)
  if (r) {
    const span = spanText(r, today)
    return span ? `올해 첫 신청은 ${span}` : ''
  }
  const both = [LAND, METRO].map((x) => ({ who: x.who, span: spanText(x, today) })).filter((x) => x.span)
  return both.length ? `올해 첫 신청은 ${both.map((x) => `${x.who} ${x.span}`).join(' · ')}` : ''
}

const AGAIN_UNTIL = '2027-03-31'
/** 첫 신청을 놓친 뒤 — 이달 안에는 다음 신청을 준비할 까닭으로(보도자료: 이후 매월 초) */
const FIRST_MONTH_UNTIL = '2027-01-31'

/** 오늘 '먼저 제안할 것' 의 왜 지금 — 지난해 떨어졌는데 다시 낼 수 있음(3월까지) · 올해 첫 신청 날 · 1월 안의 다음 신청. 그때가 아니면 '' */
export function kosmeNowText(k: KosmeJudgement, again: string, today: string, address = ''): string {
  const r = kosmeRoundOf(address)
  const span = r ? spanText(r, today) : today <= METRO.to ? `${md(LAND.from)} ~ ${md(METRO.to)}` : ''
  if (again && today <= AGAIN_UNTIL) return `지난해 떨어진 중진공 자금, 올해 다시 낼 수 있어요${span ? ` — 신청 ${span}` : ''}`
  if (k.state !== 'open' || today > FIRST_MONTH_UNTIL) return ''
  const name = k.fits.find((f) => f.state === 'fit')?.fund.name.replace(/\(.*\)$/, '') ?? '정책자금'
  return span ? `중진공 ${name} 신청 ${span}` : `중진공 ${name} — 다음 신청은 2월 초예요`
}
