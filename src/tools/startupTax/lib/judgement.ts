import type {
  FormData,
  ItemResult,
  JudgementResult,
  Lineage,
  RegistrationReference,
  Verdict,
} from '../types'
import { calcAge, formatDate, parseLocalDate, toLocalDay } from './date'
import { diagnoseExclusion } from './exclusion'
import { buildYouthStatus } from './youth'
import { buildFrameworks } from './frameworks'
import { buildLineage } from './lineage'
import { josa } from '../../../lib/josa'
import { industryRow, localClassOf } from './industries'
import {
  checkRegion,
  industryAlertOf,
  industryClassOf,
  REVISED_RULE_ALERT,
  REVISED_RULE_FROM,
  startupCreditOverlap,
  startupRates,
  startupZone,
  SMALL_YEAR,
  VENTURE_UNTIL,
  ventureWithin3y,
  type StartupRates,
  type StartupZone,
  worstOf,
} from './rules'
import { ZONE27_ALERT, ZONE27_FROM, ventureRateOf, ventureZoneLoose } from './zones'
import {
  buildConsultChecklist,
  buildConsultQuestions,
  buildExpertReview,
  buildKeyChecks,
  buildKeyReasons,
  buildMissedPoints,
  buildReasons,
  buildSavingsAdvice,
  buildSavingsLevel,
  buildSavingsPoints,
} from './consult'

// ---------------------------------------------------------------------------
// 판정 상태 라벨 / 순위 / 한줄 결론
// ---------------------------------------------------------------------------
export const VERDICT_LABEL: Record<Verdict, string> = {
  good: '감면 가능성 높음',
  caution: '주의 필요',
  conditional: '조건부 검토',
  bad: '불가 가능성 높음',
}

export const VERDICT_EMOJI: Record<Verdict, string> = {
  good: '🟢',
  caution: '🟡',
  conditional: '🟠',
  bad: '🔴',
}

// 한줄 결론 (사장님이 3초 안에 "그래서 받을 수 있는가"를 이해)
export const VERDICT_ONELINE: Record<Verdict, string> = {
  good: '현재 정보 기준으로 창업감면 적용 가능성이 높아 보입니다.',
  caution: '창업감면 가능성은 있으나 일부 핵심 항목 확인이 필요합니다.',
  conditional: '감면 가능성은 있으나 적용 여부가 크게 달라질 수 있습니다.',
  bad: '현재 정보 기준으로는 창업감면 적용이 어려워 보입니다.',
}

// D-136: 판정 대신 보여 주는 안내 (한줄 결론 자리)
export const NOTICE_MISSING_DATES = '생년월일·창업일을 입력해야 판정합니다.'
export const NOTICE_DATE_ORDER = '생년월일이 창업일보다 늦습니다. 날짜를 확인해야 판정합니다.'
export const NOTICE_PRE_STARTUP = '예비창업 — 창업 후 판정합니다. 지금 결과는 참고용입니다.'

// 긍정적일수록 높은 순위 (종합판정은 가장 보수적인 = 최저 순위 채택)
const VERDICT_RANK: Record<Verdict, number> = {
  bad: 0,
  conditional: 1,
  caution: 2,
  good: 3,
}

export const DISCLAIMER =
  '본 결과는 상담용 1차 판정이며, 실제 감면 적용 여부는 조세특례제한법, 지방세특례제한법, 업종코드, 창업 형태, 과밀억제권역 여부, 지자체 해석에 따라 달라질 수 있습니다. 최종 적용 전 세무사 또는 관할 지자체 확인이 필요합니다.'

// 법 기준 분리 안내
export const DISCLAIMER_FRAMEWORK =
  '조특법상 창업 인정과 중소기업창업 지원법상 창업기업 확인은 판단 목적과 기준이 다를 수 있습니다. 세액감면, 정책자금, 창업기업확인은 각각 별도 검토가 필요합니다.'

// ---------------------------------------------------------------------------
// A. 창업 인정 여부 판정 (4단계)
// ---------------------------------------------------------------------------
function judgeStartupRecognition(form: FormData): { verdict: Verdict; note: string } {
  switch (form.startupForm) {
    case 'brand_new':
      return { verdict: 'good', note: '완전 신규 창업으로 보여 창업 인정 가능성이 높습니다.' }
    case 'conversion':
      return {
        verdict: 'caution',
        note: '개인사업자에서 법인전환한 경우 신규 창업으로 보지 않을 수 있어 주의가 필요합니다.',
      }
    case 'acquisition':
      return {
        verdict: 'caution',
        note: '기존 사업을 양수한 경우 창업으로 인정되지 않을 가능성이 있습니다.',
      }
    case 'reopen_same':
      // 조특법은 창업이 아니다(§6⑩ — 세액감면은 불가로 본다). 창업지원법은 폐업 3년 뒤면 창업일 수 있어 '주의' 로 둔다.
      return {
        verdict: 'caution',
        note: '폐업 후 같은 업종으로 다시 시작한 경우 조특법상 창업이 아닙니다. 창업지원법은 폐업 후 3년(부도·파산 2년)이 지나면 창업으로 볼 수 있습니다.',
      }
    case 'succession':
      return {
        verdict: 'bad',
        note: '가족·특수관계인의 사업을 승계한 경우 창업으로 인정되지 않을 가능성이 높습니다.',
      }
    case 'unknown':
      return {
        verdict: 'conditional',
        note: '창업 형태가 불분명하여 창업 인정 여부 확인이 필요합니다.',
      }
    default:
      return {
        verdict: 'conditional',
        note: '창업 형태를 선택하면 창업 인정 여부를 판단할 수 있습니다.',
      }
  }
}

/**
 * D-1100 다른 사람이 하던 사업을 통째로 이어받은 것(양수 · 가족 승계)과 폐업 뒤 같은 업종을 다시 시작한 것 — 창업으로 보지 않는 것이 원칙이다(조특법 §6⑩1 · 3호).
 * 법인전환은 다르다: 새로 시작되지는 않지만 개인사업 때 남은 감면 기간을 이어받는지 볼 수 있다. 인수한 자산이 30% 이하라고 적었으면 단정하지 않는다.
 */
export function notNewStart(form: Pick<FormData, 'startupForm' | 'advanced'>): boolean {
  if (form.startupForm === 'succession' || form.startupForm === 'reopen_same') return true
  if (form.startupForm !== 'acquisition') return false
  const ratio = form.advanced.assetTakeoverRatio.trim()
  return ratio === '' || !(Number(ratio) <= 30)
}

// 창업 인정이 "약함"(부정적) 인지 — 양수/전환/승계 등
function isRecognitionWeak(v: Verdict): boolean {
  return v === 'caution' || v === 'bad'
}

// ---------------------------------------------------------------------------
// 판정에 함께 쓰는 사실 (D-136)
// ---------------------------------------------------------------------------
interface Facts {
  youthTax: boolean | null // 조특법 청년 (창업 당시 나이 기준, 35~40세는 병역 확인 전 null)
  lineage: Lineage
  baseYear: number
  datesMissing: boolean // 생년월일·창업일 없음 / 잘못됨 / 예시 날짜 / 순서 뒤바뀜
  future: boolean // 창업일이 아직 오지 않음 (예비창업)
  after2026: boolean // 2026-01-01 이후 창업 (개정 감면율표 — D-318)
  regionInconsistent: boolean // 지역 ↔ 과밀억제권역 답이 맞지 않음
  zone: StartupZone // D-318 감면율을 고르는 권역
  rates: StartupRates
  venture: boolean | null // D-325 창업 3년 안 벤처 확인(창업벤처중소기업)
  after2027: boolean // D-1077 2027-01-01 이후 창업 (네 권역 표)
  ventureRate: number // D-1077 창업벤처 감면율 — 확인일이 2027년부터면 권역마다 50 ~ 80%
  ventureLoose: boolean // D-1090 2027년부터 받은 확인인데 권역을 모름 — ventureRate 는 '적어도 이만큼'
  ventureLate: boolean // D-1090 지금 법의 끝날(2027.12.31) 뒤에 받은 확인
}

// 모든 항목에 똑같이 씌우는 상한 — 입력이 불완전하면 '가능성 높음' 이 나오지 않게
function applyInputCaps(verdict: Verdict, reasons: string[], facts: Facts): Verdict {
  let v = verdict
  if (facts.regionInconsistent) {
    v = worstOf(v, 'caution')
    reasons.push('사업장 지역과 과밀억제권역 답이 서로 맞지 않아 주소 확인이 필요합니다.')
  }
  if (facts.datesMissing) {
    v = worstOf(v, 'conditional')
    reasons.push('생년월일·창업일을 입력해야 판정합니다.')
  } else if (facts.future) {
    v = worstOf(v, 'conditional')
    reasons.push('예비창업 — 창업 후 판정합니다.')
  }
  return v
}

// ---------------------------------------------------------------------------
// C. 법인세 / 소득세 감면 (조특법 §6)
// ---------------------------------------------------------------------------
function judgeIncomeTax(form: FormData, recognition: Verdict, facts: Facts): ItemResult {
  const reasons: string[] = []
  const checkPoints: string[] = [
    '창업 지역·업종·과밀억제권역 여부에 따라 감면율(0%~100%)이 달라집니다.',
    '최초로 소득이 발생한 과세연도 기준으로 감면 기간이 산정됩니다.',
    '업종 코드(한국표준산업분류)가 감면 대상 업종에 해당하는지 확인이 필요합니다.',
    // D-1090 조특법 §128①2호(부칙 §33①) — 2027년에 시작하는 과세연도부터 추계로 신고하면 §6 감면이 없다
    '2027년 과세연도부터는 장부 없이 추계(경비율)로 신고하면 창업감면을 받지 못합니다 — 장부를 쓰는지 확인합니다.',
  ]
  let verdict: Verdict
  let consultScript: string

  const industry = industryClassOf(form.industry)
  // form.overconcentration 은 지역과 맞춰 본 값 (서울 = 과밀)
  const over = form.overconcentration
  const isYouth = facts.youthTax

  if (industry === 'excluded') {
    verdict = 'bad'
    reasons.push(industryRow(form.industry)?.note ?? '창업중소기업 세액감면 대상 업종에 해당하지 않을 가능성이 높습니다.')
    reasons.push('대상 업종 여부를 업종 코드로 다시 확인할 필요가 있습니다.')
    consultScript =
      '대표님 업종은 창업감면 대상 업종에서 제외될 수 있어, 정확한 업종 코드 확인이 먼저 필요합니다.'
  } else if (form.startupForm === 'reopen_same') {
    // D-136: 폐업 후 같은 업종 재개업은 조특법상 창업이 아니다 (§6⑩)
    verdict = 'bad'
    reasons.push('폐업 후 같은 업종을 다시 시작한 것은 조특법상 창업으로 보지 않습니다. (조특법 §6⑩)')
    reasons.push('폐업 전과 업종이 달라졌다면 결과가 달라질 수 있어 확인이 필요합니다.')
    consultScript =
      '폐업 전과 같은 업종을 다시 시작하신 경우 조특법 창업감면은 받기 어렵습니다. 업종이 달라졌는지부터 확인하겠습니다.'
  } else if (isRecognitionWeak(recognition)) {
    verdict = 'caution'
    reasons.push('창업 인정 여부가 불확실하여 감면 적용에 주의가 필요합니다.')
    reasons.push('창업 형태(전환·양수·승계 등)에 따라 적용이 제한될 수 있습니다.')
    consultScript =
      '이 케이스는 신규창업이라기보다 법인전환·사업승계로 볼 여지가 있어 창업감면 적용이 제한될 수 있습니다.'
    // 잔여 감면기간을 이어받더라도 과밀억제권역 + 청년 아님이면 원칙 0%
    if (over !== 'no' && isYouth !== true) {
      verdict = 'conditional'
      reasons.push('과밀억제권역에서 청년이 아니면 원칙적으로 감면이 없어(0%) 생계형·벤처 해당 여부 확인이 필요합니다.')
    }
  } else if (recognition === 'conditional') {
    verdict = 'conditional'
    reasons.push('창업 형태가 확인되어야 감면 적용 여부를 판단할 수 있습니다.')
    reasons.push('신규 창업으로 확인되면 감면 가능성이 높아집니다.')
    consultScript = '창업 형태(신규/전환/양수)를 먼저 확인하면 감면 가능 여부가 분명해집니다.'
  } else if (over === 'no') {
    // 과밀억제권역 밖 — D-318 2026년 이후 창업은 수도권(인구감소지역 밖)이면 한 단계 낮다(청년 75 · 일반 25)
    const zone = facts.zone
    verdict = zone === 'metro_unsure' ? 'caution' : 'good'
    const Z27: Partial<Record<StartupZone, string>> = { metro: '1권역(수도권 과밀억제권역 밖)', zone2: '2권역', zone3: '3권역', zone4: '4권역' }
    if (facts.after2027) {
      // D-1077 2027년부터 창업 — 네 권역 표(§6①). 권역은 회사 주소로, 모르면 폭으로 말한다
      const name = Z27[zone]
      const mine = isYouth === true ? facts.rates.youth : facts.rates.general
      reasons.push(
        name && mine !== null
          ? `${isYouth === true ? '청년 창업 + ' : ''}${name} — 2027년 이후 창업이라 ${isYouth === true ? '감면율' : '일반 창업중소기업 감면율'} ${mine}%입니다${isYouth !== true && mine < (facts.rates.youth ?? 0) ? `(${SMALL_YEAR}인 해는 ${facts.rates.youth}%)` : ''}.`
          : `2027년 이후 창업은 회사가 있는 권역마다 감면율이 달라요 — ${facts.rates.text}. 주소(시 · 군 · 구) ★확인`,
      )
      if (isYouth === null) reasons.push('병역 기간을 빼면 청년(감면율 우대)일 수 있어 확인이 필요합니다.')
      consultScript =
        name && mine !== null
          ? `대표님 회사는 ${name}이라 처음 소득이 난 해부터 5년 동안 법인세 · 소득세의 ${mine}%를 덜 내실 수 있어요. 업종 코드와 권역이 확정되는지만 같이 확인하겠습니다.`
          : '2027년부터 창업한 회사는 어느 시 · 군 · 구인지에 따라 감면율이 달라집니다. 사업장 주소부터 확인하겠습니다.'
    } else if (isYouth === true) {
      if (zone === 'metro') {
        reasons.push('청년 창업 + 수도권(과밀억제권역 · 인구감소지역 밖) — 2026년 이후 창업이라 감면율 75%입니다.')
        consultScript = '대표님은 청년 창업이지만 2026년부터 수도권(과밀억제권역 밖)은 감면율이 75%로 한 단계 낮아졌습니다. 그래도 5년간 법인세 · 소득세의 4분의 3을 덜 냅니다.'
      } else if (zone === 'metro_unsure') {
        reasons.push('청년 창업 + 경기 · 인천의 과밀억제권역 밖 — 2026년 이후 창업은 인구감소지역(가평 · 연천 · 강화 · 옹진)이면 100%, 아니면 75%입니다.')
        consultScript = '청년 창업이라 감면이 큽니다. 사업장 주소가 인구감소지역인지에 따라 100%인지 75%인지 정해지니 주소부터 확인하겠습니다.'
      } else {
        reasons.push('청년 창업 + 수도권 과밀억제권역 외 지역으로 유리한 조건입니다(감면율 100%).')
        reasons.push('청년창업중소기업 세액감면(높은 감면율) 적용 가능성을 검토할 수 있습니다.')
        consultScript =
          '대표님은 청년 + 비과밀억제권역 창업으로, 창업감면에서 가장 유리한 구간에 해당할 가능성이 있습니다.'
      }
    } else {
      reasons.push(
        zone === 'metro'
          ? `수도권(과밀억제권역 · 인구감소지역 밖) 창업 — 2026년 이후 창업은 일반 창업중소기업 감면율 25%입니다(${SMALL_YEAR}인 해는 75%).`
          : zone === 'metro_unsure'
            ? '경기 · 인천의 과밀억제권역 밖 — 2026년 이후 창업은 인구감소지역이면 일반 50%, 아니면 25%입니다(주소 ★확인).'
            : '비과밀억제권역 창업으로 일반 창업중소기업 세액감면(감면율 50%) 검토가 가능합니다.',
      )
      if (isYouth === null) reasons.push('병역 기간을 빼면 청년(감면율 우대)일 수 있어 확인이 필요합니다.')
      consultScript =
        '대표님 케이스는 창업감면 가능성이 있어 보이지만, 업종 코드와 최초 소득 발생연도 확인이 먼저 필요합니다.'
    }
  } else if (isYouth === true) {
    // 과밀억제권역(또는 모름) + 청년: 과밀이면 50%
    verdict = 'caution'
    if (over === 'yes') {
      reasons.push('청년 창업이지만 수도권 과밀억제권역으로 감면율이 50%로 낮아집니다.')
      reasons.push('과밀억제권역에서는 감면율이 낮아지거나 적용이 제한될 수 있습니다.')
      consultScript =
        '청년 창업이지만 과밀억제권역이라 감면율이 달라질 수 있어, 권역 여부 확인이 우선입니다.'
    } else {
      reasons.push('청년 창업이지만 과밀억제권역 여부에 따라 감면율이 50%~100%로 달라집니다.')
      reasons.push('사업장 주소로 과밀억제권역인지 먼저 확인해야 합니다.')
      consultScript = '청년 창업이라 감면 가능성은 있으나, 과밀억제권역 여부에 따라 감면율이 크게 다릅니다.'
    }
  } else {
    // D-136: 과밀억제권역(또는 모름) + 청년 아님 → 원칙 감면 0% (§6①).
    // 예외는 생계형(연 수입금액이 작은 해, §6⑥) · 벤처기업(§6②) — 판정기는 모르므로 '조건부'.
    verdict = 'conditional'
    reasons.push(
      over === 'yes'
        ? '과밀억제권역에서 청년이 아니면 창업감면이 없는 것(0%)이 원칙입니다.'
        : '과밀억제권역이라면 청년이 아닌 경우 창업감면이 없을 수 있습니다(0%).',
    )
    reasons.push(`생계형(${SMALL_YEAR})·벤처기업이면 감면받을 수 있어 확인이 필요합니다.`)
    consultScript =
      '과밀억제권역에서 청년이 아니시면 원칙적으로 감면이 없습니다. 연 수입금액이 1억 400만원 이하인 해이거나 벤처기업이면 달라지니 그것부터 확인하겠습니다.'
  }

  // D-325 창업 3년 안 벤처 확인 → 창업벤처중소기업 50%(§6② · 권역 무관). 청년 감면(50% 이상)이 아니고 §6① 감면율이 50% 보다 낮으면 이쪽이 유리하다.
  //       예전에는 '벤처기업이면 감면받을 수 있어 확인이 필요' 로만 두어, 벤처확인서가 서류함에 있어도 과밀억제권역 일반 창업은 '조건부'(0%) 였다.
  const hardNo = industry === 'excluded' || form.startupForm === 'reopen_same' || isRecognitionWeak(recognition) || recognition === 'conditional'
  const vr = facts.ventureRate
  const vZone = vr > 50 || (form.ventureDate ?? '') >= ZONE27_FROM
  if (facts.venture === true && !hardNo && isYouth !== true && (facts.rates.general ?? 0) < vr) {
    verdict = 'good'
    reasons.push(`창업 후 3년 안에 벤처기업 확인(확인일 ${form.ventureDate}) — 창업벤처중소기업 감면 ${vr}%${facts.ventureLoose ? ' 이상' : ''}(조특법 ${vZone ? '§6① · 2027년부터 확인은 권역마다 50 ~ 80%' : '§6② · 과밀억제권역도 받음'} · 확인받은 뒤 처음 소득이 난 해부터 5년).`)
    consultScript = `창업 후 3년 안에 벤처기업 확인을 받으셔서, ${vZone ? '' : '사업장 권역과 상관없이 '}5년간 법인세 · 소득세${facts.ventureLoose ? `의 ${vr}% 이상(지역마다 달라요)을` : vr === 50 ? ' 절반을' : `의 ${vr}%를`} 감면받을 수 있습니다. ${vZone && form.overconcentration !== 'yes' ? '권역이 시행령으로 확정되는지와 벤처 확인이 유지되는지를' : '벤처 확인이 유지되는지만'} 같이 보겠습니다.`
  } else if (facts.venture === false && isYouth !== true && (facts.rates.general ?? 0) < vr) {
    reasons.push(`벤처기업 확인(확인일 ${form.ventureDate})이 창업 3년 뒤라 창업벤처중소기업 감면은 해당하지 않습니다.`)
  } else if (facts.ventureLate && !hardNo && isYouth !== true) {
    reasons.push(`벤처기업 확인일이 ${form.ventureDate}입니다 — 지금 법은 2027년 12월 31일까지 확인받은 곳까지라, 기한이 연장됐는지 ★확인`)
  }

  // 업종 — 대상 업종 목록(§6③)에 확실히 있지 않으면 '가능성 높음' 금지
  if (industry === 'partial') {
    verdict = worstOf(verdict, 'caution')
    reasons.push(
      form.industry === 'wholesale_retail'
        ? '도소매업은 통신판매업만 감면 대상이라 세부 업종 확인이 필요합니다.'
        : form.industry === 'professional'
          ? '전문서비스업은 변호사·세무사·회계사 등 전문직이 감면 대상에서 빠져 세부 업종 확인이 필요합니다.'
          : (industryRow(form.industry)?.note ?? '세부 업종 확인이 필요합니다.'),
    )
  } else if (industry === 'unknown') {
    verdict = worstOf(verdict, 'caution')
    reasons.push('업종 확인 필요 — 감면 대상 업종인지 업종 코드로 확인해야 합니다.')
  }

  // 감면 기간 — 신규 창업도 5개 과세연도가 지나면 끝 (승계형은 조특법 기준 블록에서 본다)
  const L = facts.lineage
  // D-325 창업벤처는 벤처 확인받은 뒤 처음 소득이 난 해부터 5년 — 확인한 해 + 4년까지는 끝났다고 보지 않는다
  const ventureLast = facts.venture === true && form.ventureDate && !hardNo && isYouth !== true ? Number(form.ventureDate.slice(0, 4)) + 4 : null
  const lastYear = L.taxLastYear !== null && ventureLast !== null ? Math.max(L.taxLastYear, ventureLast) : L.taxLastYear
  if (!L.inherited && lastYear !== null) {
    if (facts.baseYear > lastYear) {
      verdict = 'bad'
      reasons.push(
        ventureLast !== null && lastYear === ventureLast
          ? `벤처 확인한 해부터 5개 과세연도(~${lastYear}년)가 지나 감면 기간이 끝났을 가능성이 높습니다.`
          : `창업한 해부터 5개 과세연도(~${lastYear}년)가 지나 감면 기간이 끝났을 가능성이 높습니다.`,
      )
    } else if (facts.baseYear === lastYear) {
      verdict = worstOf(verdict, 'caution')
      reasons.push(`올해(${lastYear}년)가 감면 마지막 과세연도일 수 있습니다.`)
    }
  }

  // D-318 2026년 이후 창업은 개정 감면율표로 봤다 — 예전처럼 '개정 규정 확인 필요' 로 막지 않는다
  if (facts.after2026 && !facts.after2027) reasons.push(`2026년 이후 창업 — 개정 감면율표(조특법 §6①)로 봤습니다: ${facts.rates.text}.`)
  verdict = applyInputCaps(verdict, reasons, facts)

  reasons.push('정확한 감면율은 창업지역, 업종, 과밀억제권역, 최초 소득 발생연도에 따라 달라집니다.')

  return { key: 'incomeTax', title: '법인세 / 소득세 감면', verdict, reasons, checkPoints, consultScript }
}

// 지방세(취득세·재산세) 공용 — D-1100 업종 목록이 조특법 §6③ 과 다르다(지특법 §58의3 ④): 음식점 · 통신판매 · 미용 · 수리 · 복지 · 운동시설은 없다
function applyLocalIndustry(verdict: Verdict, reasons: string[], form: FormData): Verdict {
  const label = industryRow(form.industry)?.label ?? '이 업종'
  switch (localClassOf(form.industry)) {
    case 'yes':
      return verdict
    case 'no':
      reasons.push(`${josa(label, '은/는')} 지방세 창업감면 업종 목록(지특법 §58의3 ④)에 없습니다${industryClassOf(form.industry) === 'eligible' ? ' — 소득세 · 법인세 감면 대상인 것과 다릅니다' : ''}.`)
      return 'bad'
    case 'some':
      reasons.push(`${josa(label, '은/는')} 세부 업종에 따라 지방세 창업감면 목록(지특법 §58의3 ④)에 있기도 없기도 합니다 — 업종 코드 ★확인`)
      return worstOf(verdict, 'caution')
    default:
      reasons.push('지방세 창업감면도 대상 업종이어야 하므로 업종 확인이 필요합니다.')
      return worstOf(verdict, 'caution')
  }
}

/**
 * D-225 지방세 창업감면(지특법 §58의3)은 창업일부터 4년(청년창업기업은 5년) 안에 취득한 사업용 재산만 본다 — 업력을 보지 않아
 *   2015년 창업 업체도 취득세 · 재산세가 '가능성 높음' 으로 나왔다. 업력이 4년을 넘으면 '가능성 높음' 을 내리고 까닭을 적는다.
 *   재산세는 감면이 취득 뒤 몇 해 이어지므로 그 기한 + 5년을 넘으면 '어려움'.
 */
function applyLocalAge(verdict: Verdict, reasons: string[], facts: Facts, kind: 'acquisition' | 'property'): Verdict {
  const age = facts.lineage.businessAgeYears
  // 지특법 §58의3 ① — 청년창업기업은 5년 안. 청년인지 모르면(병역 확인 전) 5년 안까지는 막지 않는다
  const span = facts.youthTax === false ? 4 : 5
  if (age === null || age <= span) return verdict
  const years = Math.floor(age)
  if (kind === 'acquisition') {
    reasons.push(`창업한 지 ${years}년이 지나 지금 사는 부동산은 취득세 창업감면(창업 후 ${span}년 안 취득) 대상이 아닙니다 — ${span}년 안에 산 것은 그때 신고했는지 ★확인`)
    return worstOf(verdict, 'caution')
  }
  if (age > span + 5) {
    reasons.push(`창업한 지 ${years}년이 지나 재산세 창업감면 기간(창업 후 ${span}년 안 취득 · 그 뒤 감면 기간)이 끝났을 가능성이 높습니다.`)
    return worstOf(verdict, 'bad')
  }
  reasons.push(`창업한 지 ${years}년이 지나 창업 후 ${span}년 안에 산 사업용 부동산만 재산세 감면이 남아 있을 수 있습니다 — 산 날 ★확인`)
  return worstOf(verdict, 'caution')
}

// ---------------------------------------------------------------------------
// D. 취득세 감면
// ---------------------------------------------------------------------------
/**
 * D-1077 지방세 창업감면(지특법 §58의3 · 제22178호) — 2027년부터 창업한 곳은 '과밀억제권역 밖' 이 아니라 '수도권 밖(수도권 인구감소지역 포함)' 만.
 * 2026년까지 창업한 곳은 종전 그대로(부칙 §9②) — null 이면 예전 판단으로.
 */
function capitalOut(form: FormData, facts: Facts): { out: boolean; why: string } | null {
  if (!facts.after2027 || form.region !== 'gyeonggi_incheon' || form.overconcentration === 'yes' || form.popDecline === 'yes') return null
  return form.popDecline === 'no'
    ? { out: true, why: '2027년 이후 창업은 수도권(인구감소지역 밖)이면 과밀억제권역 밖이어도 지방세 창업감면 대상이 아닙니다(지특법 §58의3).' }
    : { out: false, why: '2027년 이후 창업은 수도권 밖이거나 수도권 인구감소지역(가평 · 연천 · 강화 · 옹진)이어야 지방세 창업감면을 볼 수 있습니다 — 시 · 군 ★확인' }
}

function judgeAcquisitionTax(form: FormData, recognition: Verdict, facts: Facts): ItemResult {
  const reasons: string[] = []
  const checkPoints: string[] = [
    '취득한 부동산이 사업용(직접 사용)인지 확인이 필요합니다.',
    '창업일로부터 일정 기간 내 취득한 사업용 재산인지 확인이 필요합니다.',
    '지방세특례제한법상 감면 요건과 적용기한을 관할 지자체에 확인하는 것이 안전합니다.',
  ]
  let verdict: Verdict
  let consultScript: string

  const inOverconcentration = form.overconcentration === 'yes'
  const localLine = capitalOut(form, facts)

  if (isRecognitionWeak(recognition)) {
    verdict = 'bad'
    reasons.push('창업 인정 여부가 불확실하여 취득세 감면 적용이 어려울 수 있습니다.')
    reasons.push('창업으로 인정되지 않으면 취득세 감면 대상에서 제외될 수 있습니다.')
    consultScript = '창업 인정 여부가 불확실해 취득세 감면은 보수적으로 보는 것이 안전합니다.'
  } else if (recognition === 'conditional') {
    verdict = 'conditional'
    reasons.push('창업 인정 여부와 사업용 부동산 취득 계획이 확인되어야 판단할 수 있습니다.')
    reasons.push('신규 창업 + 사업용 직접 사용이면 감면 가능성이 생깁니다.')
    consultScript = '취득세는 창업 인정 여부와 사업용 부동산 취득 계획 확인 후 판단이 가능합니다.'
  } else if (inOverconcentration) {
    // D-136: 지특법 §58의3 창업중소기업 감면은 원칙적으로 과밀억제권역 밖 창업만
    verdict = 'bad'
    reasons.push('지방세 창업감면(지특법 §58의3)은 원칙적으로 과밀억제권역 밖 창업만 대상입니다.')
    reasons.push('과밀억제권역 내 취득은 중과 또는 감면 배제 대상이 될 수 있습니다.')
    consultScript =
      '과밀억제권역이라 취득세는 감면이 어렵고 오히려 불리할 수 있어, 권역·중과 여부 확인이 필요합니다.'
  } else if (localLine) {
    verdict = localLine.out ? 'bad' : 'conditional'
    reasons.push(localLine.why)
    reasons.push('2026년까지 창업한 회사는 예전 기준(과밀억제권역 밖) 그대로입니다.')
    consultScript = localLine.out
      ? '2027년부터 창업한 회사는 수도권이면 과밀억제권역 밖이어도 취득세 창업감면을 받기 어렵습니다. 수도권 밖이나 인구감소지역(가평 · 연천 · 강화 · 옹진)이면 달라집니다.'
      : '2027년부터 창업한 회사는 수도권 밖이거나 수도권 인구감소지역이어야 취득세 감면을 볼 수 있습니다. 시 · 군부터 확인하겠습니다.'
  } else if (form.overconcentration === 'no') {
    verdict = 'good'
    reasons.push('비과밀억제권역으로 창업 사업용 부동산 취득세 감면 가능성이 있습니다.')
    reasons.push('사업용으로 직접 사용하는 부동산이라면 감면 검토가 가능합니다.')
    consultScript =
      '비과밀억제권역이라 사업용 부동산 취득세 감면 가능성이 있어 보입니다. 사업용 사용 여부를 확인해 주세요.'
  } else {
    verdict = 'conditional'
    reasons.push('과밀억제권역 여부가 불분명하여 취득세 감면 판단이 어렵습니다.')
    reasons.push('권역 여부에 따라 결과가 크게 달라집니다.')
    consultScript = '과밀억제권역 여부가 확인되어야 취득세 감면 판단이 가능합니다.'
  }

  verdict = applyLocalIndustry(verdict, reasons, form)
  verdict = applyLocalAge(verdict, reasons, facts, 'acquisition')
  verdict = applyInputCaps(verdict, reasons, facts)

  return { key: 'acquisitionTax', title: '취득세 감면', verdict, reasons, checkPoints, consultScript }
}

// ---------------------------------------------------------------------------
// E. 재산세 감면
// ---------------------------------------------------------------------------
function judgePropertyTax(form: FormData, recognition: Verdict, facts: Facts): ItemResult {
  const reasons: string[] = []
  const checkPoints: string[] = [
    '해당 부동산을 사업에 직접 사용하는지(자가 사용) 확인이 필요합니다.',
    '단순 투자용·임대용 부동산은 감면 대상에서 제외될 수 있습니다.',
    '재산세 감면은 본 진단에서 별도 입력을 받지 않으므로 안내 위주로 참고해 주세요.',
  ]
  const localLine = capitalOut(form, facts)
  let verdict: Verdict
  let consultScript: string

  if (isRecognitionWeak(recognition)) {
    verdict = 'caution'
    reasons.push('창업 인정 여부가 불확실하여 재산세 감면도 보수적으로 봐야 합니다.')
    reasons.push('사업용 직접 사용 부동산이 아니라면 감면이 어렵습니다.')
    consultScript =
      '재산세 감면은 창업 인정과 사업용 직접 사용이 전제이므로, 두 가지를 먼저 확인해 주세요.'
  } else if (recognition === 'conditional') {
    verdict = 'conditional'
    reasons.push('창업 형태가 확인되어야 재산세 감면 판단이 가능합니다.')
    reasons.push('사업용 직접 사용 여부도 함께 확인되어야 합니다.')
    consultScript = '재산세 감면은 창업 인정 여부와 부동산 사용 형태 확인 후 판단이 가능합니다.'
  } else if (form.overconcentration === 'yes') {
    // D-136: 과밀억제권역이면 재산세도 창업감면 대상 밖이 원칙 (지특법 §58의3)
    verdict = 'bad'
    reasons.push('지방세 창업감면(지특법 §58의3)은 원칙적으로 과밀억제권역 밖 창업만 대상입니다.')
    reasons.push('과밀억제권역 창업은 재산세 감면도 받기 어렵습니다.')
    consultScript = '과밀억제권역 창업이라 재산세 창업감면은 어렵습니다. 예외가 있는지만 확인하겠습니다.'
  } else if (localLine) {
    verdict = localLine.out ? 'bad' : 'conditional'
    reasons.push(localLine.why)
    reasons.push('사업용 직접 사용 여부도 함께 확인되어야 합니다.')
    consultScript = '2027년부터 창업한 회사는 수도권 밖이거나 수도권 인구감소지역이어야 재산세 창업감면을 볼 수 있습니다.'
  } else if (form.overconcentration !== 'no') {
    verdict = 'conditional'
    reasons.push('과밀억제권역 여부가 확인되어야 재산세 감면 판단이 가능합니다.')
    reasons.push('사업용 직접 사용 여부도 함께 확인되어야 합니다.')
    consultScript = '과밀억제권역 여부와 부동산 사용 형태가 확인되어야 재산세 감면 판단이 가능합니다.'
  } else {
    verdict = 'good'
    reasons.push('창업 인정 가능성이 있고 사업용 직접 사용 부동산이면 감면 가능성이 있습니다.')
    reasons.push('단, 투자용·임대용 부동산은 불리하므로 사용 형태 확인이 필요합니다.')
    consultScript =
      '사업장으로 직접 사용하는 부동산이라면 재산세 감면 가능성이 있습니다. 임대·투자용이면 달라집니다.'
  }

  verdict = applyLocalIndustry(verdict, reasons, form)
  verdict = applyLocalAge(verdict, reasons, facts, 'property')
  verdict = applyInputCaps(verdict, reasons, facts)

  return { key: 'propertyTax', title: '재산세 감면', verdict, reasons, checkPoints, consultScript }
}

// ---------------------------------------------------------------------------
// F. 등록면허세 — 종합판정 제외, 별도 참고
// ---------------------------------------------------------------------------
function buildRegistrationReference(form: FormData): RegistrationReference {
  const checkPoints: string[] = [
    '현재 시점의 지방세특례제한법 개정·일몰(적용기한) 여부를 확인해야 합니다.',
    '관할 지자체의 해석 및 적용기한을 직접 확인하는 것이 안전합니다.',
    '법인 설립 등기 시점과 과밀억제권역 중과 여부를 확인해야 합니다.',
  ]
  let note =
    '법인설립 등기 관련 등록면허세 감면은 개정·적용기한에 민감해 단정하기 어렵습니다. 세무사 또는 관할 지자체 확인이 필요합니다.'

  if (form.businessType === 'individual') {
    note += ' (개인사업자는 법인설립 등기 감면과 직접 관련이 적을 수 있습니다.)'
  } else if (form.overconcentration === 'yes') {
    note += ' (과밀억제권역 내 설립 등기는 등록면허세 중과 가능성도 함께 확인해야 합니다.)'
  }

  return { title: '등록면허세 (참고)', note, checkPoints }
}

// ---------------------------------------------------------------------------
// ★ 세무사 확인 필요 — 판정기가 단정하지 못한 이유 (D-136)
// ---------------------------------------------------------------------------
function buildAlerts(form: FormData, facts: Facts, age: number | null, regionAlert: string | null): string[] {
  const out: string[] = []
  const industry = industryClassOf(form.industry)

  if (regionAlert) out.push(regionAlert)

  const industryAlert = industryAlertOf(form.industry)
  if (industryAlert) out.push(industryAlert)

  if (form.startupForm === 'reopen_same') {
    out.push('폐업 후 같은 업종 재개업은 조특법상 창업이 아닙니다(§6⑩). 폐업 전과 업종이 정말 같은지 ★확인')
  }

  // 과밀(또는 모름) + 청년 아님 → 원칙 0%. D-325 창업 3년 안 벤처 확인이면 0% 대신 창업벤처 50% — 확인 유지만 본다
  if (industry !== 'excluded' && form.overconcentration !== 'no' && facts.youthTax !== true) {
    out.push(
      facts.venture === true
        ? `창업 3년 안 벤처 확인(${form.ventureDate}) — 과밀억제권역이어도 창업벤처중소기업 감면 ${facts.ventureRate}%. 감면 기간 중 벤처 확인이 끊기지 않았는지 ★확인`
        : `과밀억제권역에서 청년이 아니면 감면 0%가 원칙입니다. 생계형(${SMALL_YEAR})·벤처기업이면 감면 가능 — ★확인`,
    )
  }

  if (facts.youthTax === null && age !== null) {
    out.push(`창업 당시 만 ${age}세 — 병역 기간(최대 6년)을 빼면 청년일 수 있습니다. 병역 기간 ★확인`)
  }
  if (form.businessType === 'corporation' && (facts.youthTax === true || (facts.youthTax === null && age !== null))) {
    out.push('법인은 청년 대표가 최대주주(최대출자자)여야 청년 감면을 받습니다 — 지분 ★확인')
  }

  // 감면 기간 (과세연도)
  const L = facts.lineage
  if (L.taxLastYear !== null && L.hasTaxRemaining === false) {
    out.push(
      `감면 기간(~${L.taxLastYear}년 과세연도)이 끝난 것으로 봤습니다. 처음 소득이 난 해가 늦었거나 지난 해분 신고·경정청구가 남았다면 받을 수 있습니다 — ★확인`,
    )
  } else if (L.taxLastYear !== null && L.taxRemainingYears === 1) {
    out.push(`올해(${L.taxLastYear}년)가 감면 마지막 과세연도일 수 있습니다. 처음 소득이 난 해에 따라 달라집니다 — ★확인`)
  }
  // 끝났거나 마지막 해일 때만 — 법인 사업연도가 1~12월이 아니면 경계가 달라진다
  if (L.taxLastYear !== null && L.taxRemainingYears !== null && L.taxRemainingYears <= 1 && form.businessType === 'corporation') {
    out.push('과세연도는 1~12월로 계산했습니다. 법인 사업연도가 다르면 감면 기간이 달라집니다 — ★확인')
  }

  if (facts.zone === 'metro_unsure' && !facts.after2027) out.push(REVISED_RULE_ALERT)
  // D-1077 권역이 감면율을 가르는 경우에만 — 과밀억제권역은 권역표와 상관없다
  if (zoneAlertOn(facts, form)) out.push(ZONE27_ALERT)

  // D-1090 추계 신고면 2027년 과세연도부터 감면 0 — 개인사업자는 간편장부 · 경비율로 신고하는 곳이 많다
  if (industry !== 'excluded' && form.businessType === 'individual' && facts.baseYear >= 2027 && L.hasTaxRemaining !== false)
    out.push('2027년 과세연도부터는 장부 없이 추계(단순 · 기준경비율)로 신고하면 창업감면을 받지 못합니다(조특법 §128) — 올해 장부를 쓰고 있는지 ★확인')

  // D-336 2025년 이후 창업 — 같은 해 통합고용세액공제와 함께 못 받을 수 있다(직원을 늘리는 해에 큰 쪽 비교)
  if (industry !== 'excluded' && startupCreditOverlap(form.startupDate) === 'excluded') {
    out.push('2025년 이후 창업 — 같은 과세연도에 통합고용세액공제와 함께 받지 못할 수 있습니다(개정 조특법). 직원을 늘린 해에는 두 혜택 중 큰 쪽을 비교 — ★확인')
  }

  // D-1100 소득세 감면은 되는데 취득세 · 재산세 목록에는 없는 업종(음식점 · 온라인 판매 · 미용실 …)
  if (industry === 'eligible' && localClassOf(form.industry) === 'no' && form.overconcentration !== 'yes') {
    out.push(`${josa(industryRow(form.industry)?.label ?? '이 업종', '은/는')} 소득세 · 법인세 감면 업종이지만 취득세 · 재산세 창업감면 업종 목록(지특법 §58의3)에는 없습니다 — 부동산을 살 계획이면 따로 ★확인`)
  }
  if (form.overconcentration === 'yes' && industry !== 'excluded') {
    out.push('과밀억제권역 창업은 취득세·재산세 창업감면(지특법 §58의3) 대상이 아닌 것이 원칙입니다 — 예외 ★확인')
  }

  return [...new Set(out)]
}

/** D-1077 네 권역이 감면율을 가르는가 — 2027년 이후 창업(과밀억제권역 밖) · 2027년부터 받은 벤처 확인 */
function zoneAlertOn(facts: Facts, form: FormData): boolean {
  if (form.overconcentration === 'yes') return false
  return facts.after2027 || (facts.venture === true && (form.ventureDate ?? '') >= ZONE27_FROM && (facts.ventureRate > 50 || facts.ventureLoose))
}

/** D-318 감면율 한 줄 — '감면율 75%(2026년 이후 창업 · 수도권 과밀억제권역 밖)' */
const ZONE_LABEL: Record<StartupZone, string> = {
  outside: '과밀억제권역 밖',
  metro: '수도권(과밀억제권역 · 인구감소지역 밖)',
  metro_unsure: '경기 · 인천 과밀억제권역 밖',
  zone2: '2권역',
  zone3: '3권역',
  zone4: '4권역',
  local_unsure: '수도권 밖(권역 확인 전)',
  overcrowded: '수도권 과밀억제권역',
  unknown: '권역 확인 전',
}
function taxRateOf(facts: Facts, isYouth: boolean | null, form: FormData): JudgementResult['taxRate'] {
  const { zone, rates, after2026, after2027, ventureRate } = facts
  // D-325 창업 3년 안 벤처 확인 — 청년이 아니면 일반 창업과 창업벤처 중 큰 쪽
  const ventureWins = facts.venture === true && isYouth !== true && (rates.general ?? 0) < ventureRate
  const applied = isYouth === true ? rates.youth : isYouth === false ? (ventureWins ? ventureRate : rates.general) : null
  const where = after2027 && zone === 'metro' ? '1권역(과밀억제권역 밖)' : zone === 'outside' && after2026 ? (form.region === 'gyeonggi_incheon' ? '수도권 인구감소지역' : '수도권 밖') : ZONE_LABEL[zone]
  const when = after2027 ? '2027년 이후 창업' : after2026 ? '2026년 이후 창업' : '2025년까지 창업'
  // D-1100 대상 업종 목록에 없는 업종 — '감면율 청년 100%' 를 불가 판정 옆에 두지 않는다(숫자는 그대로 · 글과 남은 기간만)
  const out = industryClassOf(form.industry) === 'excluded' ? industryRow(form.industry)?.note : notNewStart(form) ? (form.startupForm === 'reopen_same' ? '폐업한 뒤 같은 업종을 다시 시작하면 창업으로 보지 않는 것이 원칙이에요(조특법 제6조 제10항)' : '다른 사람이 하던 사업을 이어받으면 창업으로 보지 않는 것이 원칙이에요(조특법 제6조 제10항)') : undefined
  const line = out ?? (
    ventureWins && applied !== null
      ? `감면율 ${applied}%${facts.ventureLoose ? ' 이상(권역 확인 전)' : ''} — 창업벤처중소기업(창업 3년 안 벤처 확인${(form.ventureDate ?? '') >= ZONE27_FROM ? ` · 2027년부터 확인은 권역마다` : ' · 권역 무관'})`
      : applied !== null
        ? `감면율 ${applied}% — ${when} · ${where}${isYouth ? ' · 청년' : ''}`
        : `감면율 ${rates.text} — ${when} · ${where}${ventureWins ? ` · 벤처 확인으로 최소 ${ventureRate}%` : ''}`
  )
  // D-326 감면 기간 끝 해 — 창업한 해 + 4년(창업벤처는 확인한 해 + 4년까지). 승계형은 lineage 가 정한 해
  const ventureLast = ventureWins && form.ventureDate ? Number(form.ventureDate.slice(0, 4)) + 4 : null
  const L = facts.lineage.taxLastYear
  const lastYear = out ? null : L !== null && ventureLast !== null ? Math.max(L, ventureLast) : L
  return { zone, youth: rates.youth, general: rates.general, applied: out ? 0 : applied, line, venture: ventureWins && !out, ventureLoose: ventureWins && !out && facts.ventureLoose, lastYear, baseYear: facts.baseYear }
}

// ---------------------------------------------------------------------------
// 종합 판정
// ---------------------------------------------------------------------------
export function judge(inputForm: FormData, baseDate: Date = new Date()): JudgementResult {
  // D-136: 지역과 과밀억제권역 답을 맞춰 본다 (서울 = 전 지역 과밀). 판정은 맞춘 값으로 한다.
  const region = checkRegion(inputForm)
  const form: FormData =
    region.effective === inputForm.overconcentration
      ? inputForm
      : { ...inputForm, overconcentration: region.effective }

  const today = toLocalDay(baseDate)
  const lineage = buildLineage(form, baseDate)
  const birth = parseLocalDate(form.birthDate)
  const start = parseLocalDate(form.startupDate)
  const future = start !== null && start.getTime() > today.getTime()

  // D-136: 조특법 청년은 "창업 당시" 나이 — 승계형은 실질 창업일(기존 사업 최초 개시일) 기준
  const youthStart = parseLocalDate(lineage.effectiveStartDate) ?? start
  const rawAge = birth && youthStart ? calcAge(form.birthDate, youthStart) : null
  const dateOrderWrong = rawAge !== null && rawAge < 0
  const age = dateOrderWrong ? null : rawAge
  const rawAgeNow = birth ? calcAge(form.birthDate, today) : null
  const ageNow = rawAgeNow !== null && rawAgeNow >= 0 ? rawAgeNow : null

  const youth = buildYouthStatus(age, ageNow)
  const isYouth = youth.taxLaw
  const recognition = judgeStartupRecognition(form)

  const after2026 = start !== null && formatDate(start) >= REVISED_RULE_FROM
  const after2027 = start !== null && formatDate(start) >= ZONE27_FROM
  const zone = startupZone(form, after2026, after2027)
  const facts: Facts = {
    youthTax: isYouth,
    lineage,
    baseYear: today.getFullYear(),
    datesMissing: !birth || !start || dateOrderWrong,
    future,
    after2026,
    regionInconsistent: region.inconsistent,
    zone,
    rates: startupRates(zone, after2026, after2027),
    after2027,
    ventureRate: ventureRateOf(form.ventureDate, form.overconcentration === 'yes', form.zone27, form.region === 'metro_city' || form.region === 'other_local'),
    ventureLoose: ventureZoneLoose(form.ventureDate, form.overconcentration === 'yes', form.zone27),
    // 지금 법은 2027년 12월 31일까지 확인받은 곳까지 — 그 뒤 확인은 연장됐는지 모른다
    ventureLate: (form.ventureDate ?? '') > VENTURE_UNTIL,
    venture: start !== null && !((form.ventureDate ?? '') > VENTURE_UNTIL) ? ventureWithin3y(formatDate(start), form.ventureDate) : null,
  }

  const checked = form.checkItems
  const anyChecked =
    checked.incomeTax || checked.acquisitionTax || checked.propertyTax || checked.registrationTax

  // 감면율이 0% 로 정해졌거나(과밀억제권역 · 청년 아님 · 벤처 확인 없음) 이어받은 사업이면 종합 · 세액감면 항목 · 조특법 블록이 모두 '어려움' 이다
  //  (예전에는 종합만 '어려워 보입니다' 이고 바로 아래 항목은 '가능성 검토 필요' 라 같은 종이에서 말이 달랐다). 예외는 항목의 까닭 · ★ 확인 줄에 남는다
  const taxRate = taxRateOf(facts, isYouth, form)
  const income = judgeIncomeTax(form, recognition.verdict, facts)
  if (taxRate.applied === 0) income.verdict = 'bad'

  // 핵심 항목 (종합판정 대상): 법인세 / 취득세 / 재산세
  const allCore: ItemResult[] = [
    income,
    judgeAcquisitionTax(form, recognition.verdict, facts),
    judgePropertyTax(form, recognition.verdict, facts),
  ]
  const coreItems = allCore.filter((item) => !anyChecked || checked[item.key])

  // 등록면허세 참고 (선택 시 또는 전체일 때 표시)
  const showRegistration = !anyChecked || checked.registrationTax
  const registration = showRegistration ? buildRegistrationReference(form) : null

  const alerts = buildAlerts(form, facts, age, region.alert)
  const frameworks = buildFrameworks(
    form,
    allCore,
    recognition.verdict,
    youth,
    registration ? registration.note : buildRegistrationReference(form).note,
    lineage,
    [...(facts.zone === 'metro_unsure' && !facts.after2027 ? [REVISED_RULE_ALERT] : []), ...(zoneAlertOn(facts, form) ? [ZONE27_ALERT] : [])],
  )

  // 종합판정 — D-1100 소득세 · 법인세 감면을 따라간다. 취득세 · 재산세는 사업용 부동산을 살 때만 있는 세금이라 따로 적는다.
  //  예전에는 셋 중 가장 나쁜 것이 종합이어서, 법인세 50% 감면 대상인 서울 청년 창업이 '어려워 보입니다'(취득세가 안 돼서)로 나왔다.
  //  부동산 쪽만 골라 본 때에는 그 항목들 가운데 가장 보수적인 것.
  // D-136: 조특법 기준(세액감면) 판정보다 좋게 나오지 않는다 — 머리 판정이 법 기준 블록과 어긋나지 않게
  let overall: Verdict = 'good'
  if (coreItems.length === 0) {
    overall = 'conditional'
  } else {
    for (const item of coreItems.includes(income) ? [income] : coreItems) {
      if (VERDICT_RANK[item.verdict] < VERDICT_RANK[overall]) overall = item.verdict
    }
  }
  const taxLaw = frameworks.find((f) => f.key === 'taxLaw')
  if (taxLaw) overall = worstOf(overall, taxLaw.verdict)

  const notice = facts.datesMissing
    ? dateOrderWrong
      ? NOTICE_DATE_ORDER
      : NOTICE_MISSING_DATES
    : future
      ? NOTICE_PRE_STARTUP
      : null

  const keyChecks = buildKeyChecks(form)

  return {
    overall,
    oneLineConclusion: notice ?? VERDICT_ONELINE[overall],
    notice,
    alerts,
    reasons: buildReasons(form, isYouth, age),
    keyReasons: buildKeyReasons(form),
    keyChecks,
    savingsPoints: buildSavingsPoints(coreItems, overall, recognition.verdict),
    savingsAdvice: buildSavingsAdvice(keyChecks),
    savingsLevel: buildSavingsLevel(form, coreItems, overall, recognition.verdict, isYouth),
    missedPoints: buildMissedPoints(form, isYouth),
    expertReview: buildExpertReview(form, coreItems, isYouth, age),
    isYouth,
    age,
    youth,
    frameworks,
    taxRate,
    lineage,
    startupRecognition: recognition.verdict,
    startupRecognitionNote: recognition.note,
    exclusionReasons: diagnoseExclusion(form),
    coreItems,
    registration,
    consultQuestions: buildConsultQuestions(form, isYouth),
    consultChecklist: buildConsultChecklist(form),
  }
}
