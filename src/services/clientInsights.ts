/**
 * 업체 상세 '맞춤 추천' — 업체 기록 하나로 모든 모듈의 판정을 한 번에 (D-144).
 *
 * 대표 지시: 서류만 넣으면 지금까지 · 앞으로 도입할 모듈이 저절로 분석해서, 적합하거나 가능성 높은 것을
 * 모듈을 따로 열지 않아도 맞춤 추천 맨 앞에 보여 준다.
 *
 *  - 모듈마다 '판정 함수' 하나(INSIGHT_PROVIDERS). 새 모듈은 함수 하나를 더하면 맞춤 추천 · 다음 행동에 저절로 들어온다.
 *  - 각 판정은 모듈 화면이 쓰는 엔진 그대로다(정책자금 runDiagnosis · 창업감면 judge · 지원사업 matchesFor …) —
 *    맞춤 추천과 모듈 화면의 답이 다르지 않게.
 *  - 모르는 것은 짐작하지 않는다 — 판정에 꼭 필요한 정보가 없으면 '정보가 더 필요해요' 와 무엇이 필요한지.
 *  - 규칙 계산이다(AI · LLM 호출 없음). 저장하지 않고 볼 때마다 계산한다 — 업체 정보가 바뀌면 판정도 바로 바뀐다.
 */
import type { ClientOpsRecord } from '../types/clientOps'
import { DURU_MAX_EMPLOYEES, DURU_MONTHS, duruOn } from './duruRule'
import { clientFacts, type ClientFacts } from '../tools/shared/clientPrefill'
import { candidatesUntouched, clientLabFeasibility, savedAssessFor } from '../tools/labcare/lib/assessForm'
import { customFactEntries, customFactValue, researchLabOf, usableFactValue } from './customerFacts'
import { yearOverYear } from './withholdingReport'
import { unclaimedCardLine } from '../tools/employment/lib/unclaimed'
import { retireCardLine } from '../tools/employment/lib/retirePlan'
import { latestToolResult, latestEmploymentRoster } from './toolResultGroups'
import { certInsightOf } from '../certification/integration/certInsight'
import { matchesFor, type GrantNotice } from './grants/grantMatch'
import { hasDocNamed } from './docRequests'
import { credentialsOf, profileOfRecord, missingForMatch } from './grants/grantProfile'
import { grantWhatIfs, whatIfLine } from './grants/grantWhatIf'
import { DEFAULT_INPUT as DEFAULT_POLICY_INPUT, runDiagnosis } from '../tools/policyFunding/diagnosis'
import { kosmeInYear, kosmeNowText, kosmeOfficesOf, kosmeOpensText } from '../tools/policyFunding/kosme/judge'
import { kosmeHistory } from '../tools/policyFunding/kosme/history'
import { semasFirstOpen, semasInYear, semasNowText, semasOfficesOf, semasWait } from '../tools/policyFunding/semas/judge'
import { policyCliff } from '../tools/policyFunding/lib/policyCliff'
import { policyInputOf } from './policyInputOf'
import { policyOngoing } from './policyOngoing'
import { policyApplyAsk, policyApplyMessage } from './policyApply'
import { judge } from '../tools/startupTax/lib/judgement'
import { EMPTY_FORM, openSavedForm } from '../tools/startupTax/lib/formDefaults'
import { isStartupTaxJudged, loadStartupTaxForm, normalizeStartupTaxForm, startupTaxEditedAt, startupTaxJudgedAt } from '../tools/startupTax/lib/formStore'
import { finerIndustry } from '../tools/startupTax/lib/industries'
import { METRO_POP_DECLINE, startupCreditOverlap } from '../tools/startupTax/lib/rules'
import { zone27Of, type Zone27 } from '../tools/startupTax/lib/zones'
import type { FormData as StartupForm, Region } from '../tools/startupTax/types'
import { placeOf } from './grants/grantMatch'
import { DEFAULT_PROGRAMS, programForRegion, rosterSubsidyTotal } from '../tools/employment/lib/programs'
import { continuingOf } from './workRules'
import { creditYears, headcountOf, headcountTaxCredit, headText, regionTypeOf, type RosterHeadcount } from '../tools/employment/lib/taxCredit'
import { josa } from '../lib/josa'
import { filledTaxProfile, loanPlan, retirePlan, salaryOrDividend, shareValueOf, viewProfile } from './taxPlan'
import { CONVERT_MIN, businessIncomeOf, convertCompare, diligentLine } from './corpConvert'
import { scenarioPath, scenarioPreset } from './scenarioPresets'
import { heardHiring, heardTax, type HeardNeed } from './heardNeeds'
import { refundOpen, reliefYearsOf, type ReliefYear } from './taxReturnDoc'
import { labFit } from './labFit'

// D-479 판정 이름표는 작은 파일에 — AI 지시문 묶음이 이름표 때문에 판정 엔진 전체를 받지 않게(여기서 다시 내보낸다)
import { INSIGHT_TONE_LABEL, needsDocs, type InsightTone } from './insightLabels'
export { INSIGHT_TONE_LABEL }
export type { InsightTone }

export interface Insight {
  /** 기능 키(요금제 권한 · 모듈 경로와 같다). 지원사업은 'grants' */
  key: string
  label: string
  tone: InsightTone
  headline: string
  detail: string
  /** 판정에 더 필요한 것(서류 · 정보 이름) */
  missing: string[]
  /** D-1111 이 회사에 꺼내는 까닭 — 대본 첫머리('제품을 직접 만드시니'). 업체 기록에 있는 근거만 */
  because?: string
  /** D-1111 꺼낼 근거가 없는 판정(음식점의 연구소) — 판정은 그대로 보이되, 이것 때문에 대표님께 여쭙거나 자료를 부탁하지 않는다 */
  quiet?: boolean
  openPath: string
  openLabel: string
  /** 다음 행동으로 걸 만한 한 줄(없으면 null) */
  action: string | null
  /** D-191: 엔진이 이미 계산한 금액만(명부 진단 최대 지원금 · 연구소 세액공제 · 공고 금액 글) — 없으면 짐작하지 않는다 */
  amount?: string
  /** D-238: 이 업체 기록에 붙인 이 모듈의 가장 최근 결과 — 이미 해 본 것이면 '지난번 무엇 · 언제' 를 같이 보여 준다(판정 글과 같으면 없음) */
  last?: { label: string; at: string }
  /** D-313: 판정이 난 모듈의 '아직 받을 서류' 카톡 문구(정책자금 신청 서류) — 받을 것이 없으면 없음 */
  request?: { label: string; title: string; description: string; text: string; count: number }
  /** D-999 곧 넘는 문턱 — 그날 뒤 같은 진단에서 후보가 빠질 때만(정책자금 업력 · 대표 나이). 오늘 '먼저 제안할 것' 의 왜 지금 ·
   *  customer = 고객에게 가는 글(D-1004 연간 보고 — 업력 · 창업 3년 특례만 · 대표 나이는 '') */
  soon?: { on: string; why: string; customer?: string }
  /** 지금 연락할 까닭(올해 신청이 열림 · 해가 바뀌어 다시 낼 수 있음) — 오늘 '먼저 제안할 것' 의 왜 지금. 그때가 지나면 없다 */
  now?: string
  /** D-1009 대표님이 상담에서 하신 말로 나온 추천 — 고객에게 읽을 첫 문장(말하기 대본) */
  heard?: string
  /** D-1066 이미 진행 중이거나 얼마 전에 나온 것(정책자금) — 카드 · 판정은 그대로 두고 '먼저 제안할 것' 에서는 뺀다. customer = 고객 종이에 판정 대신 적는 한 줄 */
  busy?: { card: string; customer: string }
}

/** 원 → '1,440만원' · 1억 이상은 '1.2억원' */
export function manwonText(won: number): string {
  if (!Number.isFinite(won) || won <= 0) return ''
  if (won >= 100_000_000) return `${(won / 100_000_000).toLocaleString('ko-KR', { maximumFractionDigits: 1 })}억원`
  return `${Math.round(won / 10_000).toLocaleString('ko-KR')}만원`
}

export interface InsightContext {
  record: ClientOpsRecord
  today: string
  facts: ClientFacts
  notices: readonly GrantNotice[]
  /** D-232 고객 관리 카드 띠처럼 판정 색만 필요할 때 — 무거운 계산(세금 계산기)은 건너뛴다(판정 색은 같다) */
  light?: boolean
}

type Provider = (c: InsightContext) => Insight | null

const q = (record: ClientOpsRecord) => `?client=${encodeURIComponent(record.id)}`

/* ------------------------------------------------------------------ */
/* 모듈별 판정                                                            */
/* ------------------------------------------------------------------ */

const grantsInsight: Provider = ({ record, today, notices }) => {
  const profile = profileOfRecord(record, today)
  const ms = matchesFor(notices, profile, today)
  const fit = ms.filter((m) => m.verdict === 'fit')
  const check = ms.filter((m) => m.verdict === 'check')
  // D-156: 도전 체크(지켜보는 중)한 공고 — 마감은 이것만 말한다
  const picked = record.fundingApplications.filter((a) => a.noticeId && a.status === 'watching')
  const core = [!profile.sido ? '회사 주소' : '', !profile.years ? '설립일' : '', !profile.industry.trim() ? '업종' : ''].filter(Boolean)
  const open = `/grants?view=clients&client=${encodeURIComponent(record.id)}`
  if (notices.length === 0) return { key: 'grants', label: '지원사업', tone: 'need', headline: '아직 받아 둔 공고가 없어요', detail: '기업마당 공고(매일 아침 9시)나 직접 넣은 공고가 있으면 이 업체 조건에 맞는 것을 바로 골라 드려요.', missing: [], openPath: open, openLabel: '지원사업 알림', action: null }
  if (fit.length > 0) {
    // D-156: 맞는 공고 수는 알리되 마감은 자동으로 띄우지 않는다. 대표가 '도전해 볼 만함' 으로 고른 공고만 마감을 말한다
    const next = [...picked].filter((a) => a.applyDueDate).sort((a, b) => a.applyDueDate.localeCompare(b.applyDueDate))[0]
    // D-191: 가장 맞는 공고의 금액 글 그대로(숫자를 지어내지 않는다)
    const amt = fit.map((m) => m.notice.amountText.trim()).find(Boolean)
    return {
      amount: amt ? `공고 금액 ${amt}` : undefined,
      key: 'grants',
      label: '지원사업',
      tone: 'good',
      headline: `가능성 높은 지원사업 ${fit.length}건${picked.length ? ` · 도전 체크 ${picked.length}건` : ''}`,
      detail: next
        ? `${next.programName} — 마감 ${Number(next.applyDueDate.slice(5, 7))}/${Number(next.applyDueDate.slice(8, 10))}`
        : picked.length
          ? picked[0].programName
          : '해 볼 만한 공고에 ☆ 도전해 볼 만함 을 누르면 그 마감만 챙겨 드려요',
      missing: missingForMatch(profile).filter((m) => m === '직원 수' || m === '매출'),
      openPath: open,
      openLabel: '맞는 공고 보기',
      action: null,
    }
  }
  if (core.length) return { key: 'grants', label: '지원사업', tone: 'need', headline: `${josa(core.join(' · '), '을/를')} 알면 맞는 공고를 골라요`, detail: `지금 확인 필요 ${check.length}건`, missing: core, openPath: open, openLabel: '지원사업 알림', action: null }
  // D-556 한 가지만 갖추면 더 맞는 공고(인증 하나 · 직원 수) — 맞는 공고가 없을 때 무엇을 갖추면 열리는지
  const wi = grantWhatIfs(notices, profile, today, { expired: credentialsOf(record, today).expired, clientId: record.id })
  const wiText = wi.length ? `한 가지만 갖추면 공고가 더 맞아요 — ${whatIfLine(wi)}` : ''
  if (check.length) return { key: 'grants', label: '지원사업', tone: 'maybe', headline: `확인하면 맞을 수 있는 공고 ${check.length}건`, detail: [check[0].reasons.filter((r) => r.state === 'unknown').map((r) => r.label).join(' · ') + ' 확인', wiText].filter(Boolean).join(' · '), missing: [], openPath: open, openLabel: '확인할 공고 보기', action: null }
  return { key: 'grants', label: '지원사업', tone: 'no', headline: '지역 · 업력 · 업종까지 맞는 공고가 지금은 없어요', detail: wiText || '새 공고가 들어오면(매일 아침 9시) 여기에 바로 보여요.', missing: [], openPath: open, openLabel: '지원사업 알림', action: null }
}

/** D-311 '준비 서류 9/14 — 아직 사업계획서, 매출 증빙, 임대차계약서 외 2' (괄호 설명은 빼고 짧게) */
export function policyDocsLine(checks: readonly { label: string; status: string }[], show: boolean): string {
  if (!show || !checks.length) return ''
  const short = (l: string) => l.replace(/\s*\(.*\)\s*$/, '')
  const need = checks.filter((c) => c.status === '요청 필요').map((c) => short(c.label))
  const head = `준비 서류 ${checks.length - need.length}/${checks.length}`
  if (!need.length) return `${head} — 다 있어요`
  return `${head} — 아직 ${need.slice(0, 3).join(', ')}${need.length > 3 ? ` 외 ${need.length - 3}` : ''}`
}

const policyInsight: Provider = ({ record, facts, today }) => {
  // D-306 서류함의 납세증명서 · 완납증명서 → 체납 '없음'(미확인이면 엔진이 '높음' 을 막는다) · 자본잠식 → 부채비율 '높음'
  // D-620 진단 화면에서 답한 것이 있으면(이 브라우저 · 업체 기록에 붙인 것 가운데 새것) 그 답 + 업체 기록(손대지 않은 칸만)으로 — 진단 화면과 같은 채우기 규칙 · 같은 엔진.
  // (예전에는 카드가 업체 기록만 보고 따로 진단해, 화면에서 매출을 답해 1순위 기관이 바뀌어도 카드는 예전 기관 · '매출을 알면 더 정확해요' 그대로였다)
  const { input: inp, saved, core, missing, assumed, ev } = policyInputOf(record, facts, today)
  const open = `/tools/policy-funding/diagnosis${q(record)}`
  if (core.length) return { key: 'policy-funding', label: '정책자금', tone: 'need', headline: `${josa(core.join(' · '), '을/를')} 알면 바로 판정해요`, detail: '사업자등록증을 올리면 설립일 · 업종이 저절로 들어가요.', missing: core, openPath: open, openLabel: '정책자금 진단', action: null }
  const r = runDiagnosis(inp)
  const level = r.likelihoodLevel ?? r.headline?.level ?? '보통'
  // D-215: 직원 수를 모르면 1~4명(소상공인)으로 계산된다 — '높음' 으로 단정하지 않고 가정이라고 알린다(진단 화면에서 직접 골랐으면 가정이 아니다)
  const noHeadcount = assumed.includes('직원 수') && !saved?.touched.has('employees')
  // 매출 — 진단 화면에서 직접 골랐으면(전년도 매출 구간) 더 묻지 않는다
  const noRevenue = missing.includes('매출') && !(saved && (saved.touched.has('revenue') || saved.touched.has('lastYearRevenue')))
  const tone: InsightTone = level === '높음' ? (noHeadcount ? 'maybe' : 'good') : level === '보통' ? 'maybe' : 'no'
  const why = r.headline?.reasons[0] ?? r.nextAction
  const more = [noRevenue ? '매출' : '', noHeadcount ? '직원 수' : ''].filter(Boolean)
  // D-311 준비 서류 — 서류함에 있는 것은 '확보'. 서류함에 하나라도 있을 때만(새 업체에 '1/14' 를 보이지 않게)
  const docsLine = policyDocsLine(r.documentChecks ?? [], (ev.input.haveDocs ?? []).length > 0)
  // D-313 판정이 났으면(볼 만함 · 바로 제안) 아직 받을 신청 서류를 카톡 문구로
  // D-1066 심사를 기다리는 중 · 나온 지 1년 안이면 — 판정은 그대로 두고, 사실을 먼저 말하고 새로 권하는 말(다음 행동 · 신청 서류 부탁)은 뺀다
  const now = policyOngoing(record, today)
  const ask = (tone === 'good' || tone === 'maybe') && (!now || now.state === 'preparing') ? policyApplyAsk(r.documentChecks ?? [], ev.want) : null
  const askText = ask ? policyApplyMessage(record, ask, r.topAgency) : ''
  // D-999 곧 넘는 문턱(업력 1 · 3 · 7년 · 대표 만 40세) — 판정이 났을 때만 · 같은 진단을 그 칸만 바꿔 다시 돌려 빠지는 후보가 있을 때만
  // 저장된 진단 답이 업력 · 대표 나이 칸을 붙들고 있으면(기본값이 아니거나 사람이 고침) 날이 지나도 카드가 그대로 — 그 문턱은 말하지 않는다
  const live = saved ? { years: saved.input.years === DEFAULT_POLICY_INPUT.years && !saved.touched.has('years'), age: (saved.input.ceoAge ?? '미확인') === '미확인' && !saved.touched.has('ceoAge') } : {}
  const cliff = tone === 'good' || tone === 'maybe' ? policyCliff(inp, r, facts, today, live) : null
  // 중진공 그해 공고에 대어 본 것 — 진단 화면의 '중진공 공고로 보면' 칸과 같은 판정 · 같은 글
  const kosme = kosmeInYear(today) ? (r.kosme ?? null) : null
  const past = kosme ? kosmeHistory(record, today) : { again: '', check: '' }
  const office = kosme && kosme.state !== 'closed' ? kosmeOfficesOf(facts.address) : []
  const kosmeText = kosme
    ? [kosme.state !== 'closed' ? past.again || past.check : '', kosme.line + (office.length ? `(맡는 곳 ${office.join(' 또는 ')})` : ''), kosme.state !== 'closed' ? kosmeOpensText(today, facts.address) : ''].filter(Boolean).join(' · ')
    : ''
  // 중진공이 막힌 소상공인은 소상공인 자금 공고로 — 진단 화면의 '소상공인 자금 공고로 보면' 칸과 같은 판정 · 같은 글
  const semas = semasInYear(today) && (!kosme || kosme.state === 'closed') && r.semas && r.semas.state !== 'none' ? r.semas : null
  const semasWaiting = semas && semas.state !== 'closed' ? semasWait(record, today) : ''
  const semasPlace = semas && semas.state !== 'closed' ? semasOfficesOf(facts.address) : []
  const semasFirst = semas && semas.state === 'open' && !semasWaiting ? semasFirstOpen(semas, today) : null
  const semasText = semas
    ? [semasWaiting, semas.line + (semasPlace.length ? `(맡는 곳 소진공 ${semasPlace.join(' 또는 ')})` : ''), semasFirst?.when ? `${semasFirst.fund.name} 접수 ${semasFirst.when}` : ''].filter(Boolean).join(' · ')
    : ''
  // 지금 연락할 까닭 — 올해 신청이 열리는 때 · 지난해 떨어졌는데 해가 바뀐 때(진행 중인 업체는 빼고)
  const openNow =
    (kosme && !now && kosme.state !== 'closed' && !past.check ? kosmeNowText(kosme, past.again, today, facts.address) : '') ||
    (semas && !now && !semasWaiting ? semasNowText(semas, today) : '')
  return {
    key: 'policy-funding',
    label: '정책자금',
    tone,
    headline: `진행 가능성 ${level} · 추천 기관 ${r.topAgency}`,
    detail: [
      now?.text ?? '',
      more.length ? `${why} · ${josa(more.join(' · '), '을/를')} 알면 더 정확해요${noHeadcount ? '(지금은 직원 1~4명 · 소상공인으로 가정)' : ''}` : why,
      semas && semas.state !== 'closed' ? semasText : '',
      kosmeText,
      semas && semas.state === 'closed' ? semasText : '',
      cliff?.card ?? '',
      ...ev.notes.slice(0, 3),
      docsLine,
    ]
      .filter(Boolean)
      .join(' · '),
    missing: [
      ...(noRevenue ? ['매출(재무제표 · 크레탑)'] : []),
      ...(noHeadcount ? ['직원 수(4대보험 가입자 명부)'] : []),
      // 체납을 확인할 서류 — 없으면 엔진이 가능성을 '높음' 으로 올리지 않는다
      ...(ev.want.length ? [`체납 확인 — ${ev.want.join(' · ')}`] : []),
    ],
    openPath: open,
    openLabel: '정책자금 진단 열기',
    action: (tone === 'good' || tone === 'maybe') && !now ? `정책자금 상담 — ${r.topAgency} 쪽으로 준비` : null,
    ...(now ? { busy: { card: now.text, customer: now.customer } } : {}),
    ...(cliff ? { soon: { on: cliff.on, why: cliff.why, customer: cliff.customer } } : {}),
    ...(openNow ? { now: openNow } : {}),
    ...(ask && askText
      ? {
          request: {
            label: `아직 받을 서류 ${ask.items.length}가지 요청 문구`,
            title: '정책자금 신청 서류 요청 문구',
            description: `서류함에 이미 있는 서류는 뺐습니다. ${ask.ours.length ? `${ask.ours.join(' · ')}는 대표님이 직접 쓰시는 글이라 넣지 않았어요. ` : ''}어디서 떼는지 함께 적었습니다.`,
            text: askText,
            count: ask.items.length,
          },
        }
      : {}),
  }
}

/*
 * D-209 수도권 과밀억제권역 — 수도권정비계획법 시행령 [별표 1] 제1호(조세특례제한법 창업감면이 이 구역을 쓴다).
 *  경기: 의정부 · 구리 · 하남 · 고양 · 수원 · 성남 · 안양 · 부천 · 광명 · 과천 · 의왕 · 군포 — 시 전체가 안.
 *        남양주(호평 · 평내 등 일부 동만) · 시흥(반월특수지역 제외)은 동까지 봐야 해 '모름'. 그 밖의 시 · 군은 밖.
 *  인천: 강화 · 옹진군은 밖. 서구(일부 동 · 청라) · 연수구(송도) · 중구(영종) · 남동구(국가산업단지)는 경제자유구역 · 산업단지가 빠져
 *        동 · 번지까지 봐야 해 '모름'. 동구 · 미추홀구 · 부평구 · 계양구는 안.
 *        2026년 새 구 — 서해구 · 검단구(옛 서구) · 영종구(옛 중구 영종)도 동까지 봐야 해 '모름'. 제물포구(옛 중구 내륙 · 동구)는 안.
 * 예전에는 경기 · 인천을 모두 '모름' 으로 두어 상황 예시가 성남 · 인천 업체에도 '이미 밖' 이라고 말했다.
 */
const GG_OVER = ['의정부시', '구리시', '하남시', '고양시', '수원시', '성남시', '안양시', '부천시', '광명시', '과천시', '의왕시', '군포시']
const GG_PART = ['남양주시', '시흥시']
const IC_OUT = ['강화군', '옹진군']
const IC_PART = ['서구', '연수구', '중구', '남동구', '서해구', '검단구', '영종구']
function metroOver(sido: string, city: string): StartupForm['overconcentration'] {
  if (!city) return 'unknown'
  if (sido === '경기') return GG_OVER.includes(city) ? 'yes' : GG_PART.includes(city) ? 'unknown' : 'no'
  return IC_OUT.includes(city) ? 'no' : IC_PART.includes(city) ? 'unknown' : 'yes'
}

/** 중소기업 확인 — 회사 정보 '중소기업 확인' 칸 · 인증 칸 · 받은 확인서. 모르면 false(가정은 부르는 쪽에서 ★ 로) */
export function smeConfirmed(record: ClientOpsRecord): boolean {
  const re = /중소기업\s*(확인|기준)/
  // D-342 직접 만든 칸 · 예전 'cf:' 값 둘 다(customFactEntries — D-338 과 같은 길)
  if (customFactEntries(record).some(([k, v]) => re.test(`${k} ${v}`))) return true
  if (re.test(usableFactValue(record, 'certifications'))) return true
  return !!record.documents?.smeCertificate?.received
}

/** D-318 popDecline — 수도권 인구감소지역(가평 · 연천 · 강화 · 옹진)인지. 2026년 이후 창업 감면율을 가른다(시 · 군을 모르면 '') */
export function startupRegion(address: string): { region: Region | ''; over: StartupForm['overconcentration']; popDecline: NonNullable<StartupForm['popDecline']>; zone27: Zone27 | '' } {
  const { sido, city } = placeOf(address)
  // D-1077 2027년 이후 창업은 네 권역 — 주소(시 · 군 · 구)로
  const zone27 = zone27Of(address)
  if (sido === '서울') return { region: 'seoul', over: 'yes', popDecline: 'no', zone27 }
  if (sido === '경기' || sido === '인천') return { region: 'gyeonggi_incheon', over: metroOver(sido, city), popDecline: !city ? '' : METRO_POP_DECLINE.includes(city) ? 'yes' : 'no', zone27 }
  if (['부산', '대구', '광주', '대전', '울산'].includes(sido)) return { region: 'metro_city', over: 'no', popDecline: '', zone27 }
  if (sido) return { region: 'other_local', over: 'no', popDecline: '', zone27 }
  return { region: '', over: '', popDecline: '', zone27: '' }
}

/** 창업감면 판정기에 넣을 값 — 업체 기록 그대로(맞춤 추천 · 지난 해 다시 보기가 같이 쓴다) */
function startupFormOf(facts: ClientFacts): StartupForm {
  const { region, over, popDecline, zone27 } = startupRegion(facts.address)
  return {
    ...EMPTY_FORM,
    popDecline,
    zone27,
    ventureDate: facts.ventureConfirmedAt ?? '',
    businessType: facts.businessType,
    birthDate: facts.representativeBirth,
    startupDate: facts.establishedAt,
    industry: (facts.industry || '') as StartupForm['industry'],
    region,
    overconcentration: over,
    startupForm: facts.startupSaid ?? '',
  }
}

/**
 * D-620 판정기 화면이 업체 기록으로 빈 칸을 채우는 규칙 — 화면과 맞춤 추천 카드가 같이 쓴다(이미 적은 값은 덮지 않는다).
 * filled 는 '무엇을 채웠나' 한 줄에 쓴다.
 */
export function prefillStartupForm(form: StartupForm, facts: ClientFacts): { next: StartupForm; filled: string[] } {
  const filled: string[] = []
  const next = { ...form }
  if (!next.businessType && facts.businessType) {
    next.businessType = facts.businessType
    filled.push('사업자 유형')
  }
  if (!next.birthDate && facts.representativeBirth) {
    next.birthDate = facts.representativeBirth
    filled.push('대표자 생년월일')
  }
  if (!next.startupDate && facts.establishedAt) {
    next.startupDate = facts.establishedAt
    filled.push('창업일')
  }
  // D-1100 상황 질문에 대표가 답한 창업 형태 — 판정기에서 고른 것이 있으면 그것이 먼저
  // '잘 모르겠음' 은 답이 아니다 — 대표님이 답한 것이 있으면 그것으로
  if ((!next.startupForm || next.startupForm === 'unknown') && facts.startupSaid) {
    next.startupForm = facts.startupSaid
    filled.push('창업 형태')
  }
  // D-1100 예전 화면에 없던 이름(카페 · 통신판매 · 건설 …)은 사람이 새 목록에서 고른 적이 없을 때만 업체 기록대로
  const finer = next.industryPicked ? null : finerIndustry(next.industry, facts.industry, facts.industryWas)
  if ((!next.industry && facts.industry) || finer) {
    next.industry = finer ?? (facts.industry as StartupForm['industry'])
    filled.push('업종')
  }
  // D-325 서류함의 벤처기업확인서 '확인일' → 창업벤처중소기업 감면(§6②)
  if (next.ventureDate === undefined && facts.ventureConfirmedAt) {
    next.ventureDate = facts.ventureConfirmedAt
    filled.push('벤처 확인일')
  }
  // D-318 회사 주소로 권역까지 — 그냥 열어도 지역 · 과밀억제권역을 다시 고르지 않게
  if (!next.region && facts.address) {
    const place = startupRegion(facts.address)
    if (place.region) {
      next.region = place.region
      if (!next.overconcentration && place.over) next.overconcentration = place.over
      if (!next.popDecline && place.popDecline) next.popDecline = place.popDecline
      filled.push('사업장 지역(주소)')
    }
  }
  // D-1077 네 권역(2027년 이후 창업 · 2027년부터 받은 벤처 확인) — 고른 지역이 회사 주소와 같을 때만
  if (!next.zone27 && facts.address) {
    const place = startupRegion(facts.address)
    if (place.zone27 && place.region === next.region) next.zone27 = place.zone27
  }
  return { next, filled }
}

/** 업체 기록에 붙인 창업감면 판정의 답(가장 최근 것) — 판정기는 붙일 때 답을 같이 싣는다 */
export function attachedStartupForm(record: Pick<ClientOpsRecord, 'toolResults'> | null | undefined): { form: StartupForm; at: string } | null {
  let best: { form: StartupForm; at: string } | null = null
  for (const r of record?.toolResults ?? []) {
    if (r.toolKey !== 'startup-tax') continue
    const f = (r.data as { form?: unknown } | null)?.form
    if (!f || typeof f !== 'object' || Array.isArray(f)) continue
    if (!best || Date.parse(r.createdAt) > Date.parse(best.at)) best = { form: normalizeStartupTaxForm(f as Partial<StartupForm>), at: r.createdAt }
  }
  return best
}

export interface PickedStartup {
  form: StartupForm | null
  /** local = 이 브라우저에서 판정한 답 · record = 업체 기록에 붙인 답 · none = 판정한 적 없음 */
  from: 'local' | 'record' | 'none'
  at: string
}

/**
 * D-620 이 업체의 창업감면 판정 답 — 이 브라우저에서 답한 것([판정] 을 눌렀거나 답을 고친 것)과 업체 기록에 붙인 답 가운데 새것.
 * 답한 적이 없으면 없음(열기만 해도 폼은 남지만 그것은 답이 아니다). 답한 때를 모르는 예전 기록은 이 브라우저 것이 먼저(예전에 붙인 결과가 더 옛것일 수 있다).
 */
export function savedStartupFor(record: Pick<ClientOpsRecord, 'id' | 'toolResults'>): PickedStartup {
  const local = loadStartupTaxForm(record.id)
  const judgedAt = startupTaxJudgedAt(record.id)
  const editedAt = startupTaxEditedAt(record.id)
  const localAt = editedAt && (!judgedAt || Date.parse(editedAt) > Date.parse(judgedAt)) ? editedAt : judgedAt
  const att = attachedStartupForm(record)
  const answered = !!local && (isStartupTaxJudged(record.id, local) || !!editedAt)
  if (local && answered && (!att || !localAt || Date.parse(localAt) >= Date.parse(att.at))) return { form: local, from: 'local', at: localAt }
  if (att) return { form: att.form, from: 'record', at: att.at }
  return { form: null, from: 'none', at: '' }
}

/** 판정기에서 답한 것이 있으면 그 답 + 업체 기록(빈 칸만)으로 — 판정기 화면이 내는 결과와 같은 값 */
export function clientStartupJudgement(record: ClientOpsRecord, facts: ClientFacts, date: Date, picked: PickedStartup = savedStartupFor(record)): { form: StartupForm; result: ReturnType<typeof judge>; from: PickedStartup['from'] } | null {
  if (!picked.form) return null
  const form = prefillStartupForm(openSavedForm(picked.form), facts).next
  return { form, result: judge(form, date), from: picked.from }
}

/**
 * D-379 창업 5년이 지난 업체 — 감면 기간 안 해의 신고서에 창업감면이 없으면, 그해 12월 31일로 판정기를 다시 돌려 그때 대상이었는지 본다.
 * 대상이었으면 '감면 기간은 끝났지만 그해분은 경정청구(5년 안)'. 대표 생년월일을 모르면 판정하지 않는다(청년 감면율이 달라진다).
 */
export function pastStartupRefund(record: ClientOpsRecord, facts: ClientFacts, today: string): { year: number; line: string; rate: string } | null {
  if (!facts.establishedAt || !facts.representativeBirth) return null
  const est = Number(facts.establishedAt.slice(0, 4))
  const y = reliefYears(record, facts, today).find((x) => x.year >= est && x.year <= est + 4 && !x.groups.has('startup'))
  if (!y) return null
  const r = judge(startupFormOf(facts), new Date(`${y.year}-12-31T00:00:00`))
  // 창업 형태(새로 창업 · 이어받기)는 기록에 없어 보통 '조건부' — 지금 해 판정과 같이 '대상일 수 있어요' 로
  if (r.notice || r.overall === 'bad') return null
  const sme = y.groups.has('smeSpecial') ? '(중소기업 특별세액감면은 받음 — 둘 중 큰 쪽 확인)' : ''
  const was = r.overall === 'good' ? '그해는 감면 대상이었어요' : '그해 감면 대상이었을 수 있어요(창업 형태 확인)'
  return { year: y.year, line: `${y.year}년 ${returnName(facts)}에 창업중소기업 세액감면이 없어요${sme} — ${was}: 경정청구 검토(5년 안 · ★ 세무사)`, rate: r.taxRate.line }
}

const startupInsight: Provider = ({ record, today, facts }) => {
  const open = `/tools/startup-tax${q(record)}`
  // D-620 판정기에서 답한 것이 있으면(이 브라우저에서 판정 · 업체 기록에 붙인 것 가운데 새것) 그 답으로 판정한다 — 판정기 화면의 한 줄 결론과 같은 글.
  // (예전에는 카드가 업체 기록만 보고 다시 판정해, 판정기에서 '이어받은 사업' 이라 답해 '어려워 보입니다' 가 나와도 카드는 '검토해 볼 만함' 이었다)
  const mine = clientStartupJudgement(record, facts, new Date(`${today}T00:00:00`))
  if (mine && !mine.result.notice) {
    const r = mine.result
    const over5 = !!facts.establishedAt && facts.months !== null && facts.months >= 60
    // D-379 감면 기간이 끝난 업체 — 감면 기간 안 해의 신고서에 감면이 없었으면 그해분 경정청구(판정 글은 그대로 두고 덧붙인다)
    const past = over5 ? pastStartupRefund(record, facts, today) : null
    const base: InsightTone = r.overall === 'good' ? 'good' : r.overall === 'bad' ? 'no' : 'maybe'
    const tone: InsightTone = past && base === 'no' ? 'maybe' : base
    const refund = base === 'no' || over5 ? { line: '', claimed: false } : startupRefund(facts.establishedAt, facts, reliefYears(record, facts, today))
    return {
      key: 'startup-tax',
      label: '창업감면',
      tone,
      headline: r.oneLineConclusion,
      detail: [past?.line ?? '', refund.claimed ? '' : refund.line, r.taxRate.line, refund.claimed ? refund.line : '', r.keyChecks[0] ?? r.reasons[0] ?? ''].filter(Boolean).join(' · '),
      // 창업 형태까지 답했으면 더 물을 것이 없다
      missing: mine.form.startupForm ? [] : ['창업 형태(새로 창업 · 이어받기)'],
      openPath: open,
      openLabel: '창업감면 판정 열기',
      action: past ? `창업감면 — ${past.year}년분 경정청구 세무사와 검토` : base === 'good' ? '창업감면 — 감면 신청 · 경정청구 확인' : null,
    }
  }
  // 창업 5년이 지났으면 대표 나이와 상관없이 감면 기간 밖 — 묻지 않고 바로 말한다
  if (facts.establishedAt && facts.months !== null && facts.months >= 60) {
    // D-379 다만 감면 기간 안 해의 신고서에 감면이 없었으면 그해분 경정청구 — 검토해 볼 만함
    const past = pastStartupRefund(record, facts, today)
    if (past) return { key: 'startup-tax', label: '창업감면', tone: 'maybe', headline: `감면 기간은 끝났지만 ${past.year}년분 창업감면이 신고서에 없어요 — 경정청구 검토`, detail: [past.line, past.rate, `설립 ${facts.establishedAt}`].filter(Boolean).join(' · '), missing: [], openPath: open, openLabel: '창업감면 판정', action: `창업감면 — ${past.year}년분 경정청구 세무사와 검토` }
    return { key: 'startup-tax', label: '창업감면', tone: 'no', headline: '창업 5년이 지나 감면 기간이 끝났을 가능성이 커요', detail: `설립 ${facts.establishedAt}`, missing: [], openPath: open, openLabel: '창업감면 판정', action: null }
  }
  const missing = [!facts.establishedAt ? '설립일(창업일)' : '', !facts.representativeBirth ? '대표 생년월일' : ''].filter(Boolean)
  if (missing.length) return { key: 'startup-tax', label: '창업감면', tone: 'need', headline: `${josa(missing.join(' · '), '을/를')} 알면 판정해요`, detail: '사업자등록증 · 대표 신분 정보로 채워져요.', missing, openPath: open, openLabel: '창업감면 판정', action: null }
  const r = judge(startupFormOf(facts), new Date(`${today}T00:00:00`))
  if (r.notice) return { key: 'startup-tax', label: '창업감면', tone: 'need', headline: r.notice, detail: '', missing: [], openPath: open, openLabel: '창업감면 판정', action: null }
  const tone: InsightTone = r.overall === 'good' ? 'good' : r.overall === 'bad' ? 'no' : 'maybe'
  // D-378 감면 대상인데 감면 기간 안 해의 신고서에 창업감면이 없으면 — 맨 앞 줄(받고 있으면 '받고 있어요')
  const refund = tone === 'no' ? { line: '', claimed: false } : startupRefund(facts.establishedAt, facts, reliefYears(record, facts, today))
  return {
    key: 'startup-tax',
    label: '창업감면',
    tone,
    headline: r.oneLineConclusion,
    // D-318 감면율 한 줄을 먼저 — 상황 예시 · 한 장 설계서 · 판정 화면과 같은 값
    detail: [refund.claimed ? '' : refund.line, r.taxRate.line, refund.claimed ? refund.line : '', r.keyChecks[0] ?? r.reasons[0] ?? ''].filter(Boolean).join(' · '),
    // 창업 형태(신규 · 승계)는 기록에 없다 — 판정기에서 물어본다
    missing: ['창업 형태(새로 창업 · 이어받기)'],
    openPath: open,
    openLabel: '창업감면 판정 열기',
    action: tone === 'good' ? '창업감면 — 감면 신청 · 경정청구 확인' : null,
  }
}

/**
 * D-302 명부 날짜로 센 인원(서류 올리기 · 명부 화면이 붙임) → 통합고용세액공제. 단가는 볼 때마다 지금 업체 주소 · 중소기업 확인으로.
 * 작년보다 줄었으면 공제 없음 · 같으면 '1명 늘면' 힌트. 직원 300명 이상인데 중소기업 확인이 없으면 단가를 정하지 않는다.
 */
export function rosterCredit(record: ClientOpsRecord, facts: ClientFacts, hc: RosterHeadcount): { won: number; threeYear: number; line: string; basis: string; assumptions: string[] } | null {
  const sme = smeConfirmed(record)
  if (!sme && facts.employeeCount !== null && facts.employeeCount >= 300) return null
  const sido = placeOf(facts.address).sido
  const region = regionTypeOf(sido || null)
  const { units, estimate } = headcountTaxCredit(hc, region, 'sme')
  const p = `${hc.prev.year}년 평균 ${headText(hc.prev.total)}명`
  const c = `${hc.cur.year}년 ${hc.cur.actualMonths < 12 ? '예상 ' : ''}${headText(hc.cur.total)}명`
  const assumptions = [
    ...(hc.basis === 'current' ? ['지금 직원만 있는 명부 — 작년에 그만둔 사람이 있으면 공제가 줄어요'] : []),
    ...(sme ? [] : ['중소기업으로 보고 계산(★ 중소기업 확인서)']),
    ...(region ? [] : ['주소를 몰라 수도권 단가(더 낮은 쪽)로 계산']),
  ]
  const won = estimate.creditTotal ?? 0
  // D-330 2026년 개편 — 1년 차는 작고 2 · 3년 차가 크다. 인원을 유지할 때 3년 합계(개편표일 때만 · 예전 표는 3년 같은 금액이라 따로 안 적음)
  const threeYear = units.table === 2026 && won > 0 ? creditYears(units, estimate.incYouth ?? 0, estimate.incNormal ?? 0).reduce((a, b) => a + b, 0) : 0
  // basis: 금액을 제목 · 금액 줄이 이미 말할 때 설명 칸에 쓸 '어떻게 셌나' 만
  const basis = `${p} → ${c} · 명부 날짜로 셈 · 세무사 확인`
  if (won > 0) return { won, threeYear, line: `통합고용세액공제 예상 ${threeYear ? `1년 차 약 ${manwonText(won)} · 3년 약 ${manwonText(threeYear)}` : `약 ${manwonText(won)}`}(${basis})`, basis, assumptions }
  if (hc.cur.total < hc.prev.total) return { won: 0, threeYear: 0, line: `${c} — ${p}보다 적어 통합고용세액공제는 없어요 · 지난해 공제를 받았다면 추징 확인`, basis, assumptions }
  // D-319 2026년부터 늘어난 인원은 1 · 2 · 3년 차 단가가 다르다
  const per = units.table === 2026 ? `1년 차 약 ${manwonText(units.youth * 10_000)}(유지하면 2년 차 ${manwonText(units.schedule.youth[1] * 10_000)} · 3년 차 ${manwonText(units.schedule.youth[2] * 10_000)})` : `1년에 약 ${manwonText(units.youth * 10_000)}`
  return { won: 0, threeYear: 0, line: `${c} — ${p}와 같아요 · 청년 등 1명 늘면 ${per} 덜 내요`, basis, assumptions }
}

/**
 * D-339 만 60세 이상 직원이 있으면 — 취업규칙의 정년 · 계속고용 제도(회사 정보 '정년 · 계속고용' 칸)로 계속고용장려금 기회를 한 줄.
 * 제도가 없으면 '정년을 1년 넘게 운영한 회사가 넣어 시행하면' 이 제안 거리, 칸이 비면 취업규칙을 올리라고.
 */
function seniorRuleLine(record: ClientOpsRecord, seniorCount: unknown, sido: string): string {
  const n = typeof seniorCount === 'number' ? seniorCount : 0
  if (n <= 0) return ''
  const region = sido ? (['서울', '경기', '인천'].includes(sido) ? '수도권' : '비수도권') : null
  const per = manwonText(programForRegion(DEFAULT_PROGRAMS.senior_continue, region).totalAmount)
  const state = continuingOf(customFactValue(record, '정년 · 계속고용'))
  if (state === 'yes') return `만 60세 이상 ${n}명 — 취업규칙에 계속고용 제도 있음: 정년 지난 직원은 계속고용장려금 후보(1명 최대 ${per} · ★ 제도 전 정년 1년 넘게 운영 · 60세 이상 30% 이하)`
  if (state === 'no') return `만 60세 이상 ${n}명 — 취업규칙에 정년 뒤 재고용 조항이 없어요: 정년을 1년 넘게 운영한 회사가 넣어 시행하면 계속고용장려금(1명 최대 ${per}) 제안 거리`
  return `만 60세 이상 ${n}명 — 취업규칙(정년 · 재고용 조항)을 올리면 계속고용장려금 요건을 바로 봐요`
}

/**
 * D-376 두루누리 사회보험료 지원 — 근로자 10명 미만 · 월 보수 270만원 미만 새 가입자(비율은 해마다 — `duruRule.ts` 한 표).
 * 금액은 보험별 요율 · 계산 상한이 있어 계산하지 않는다(대상 여부만) — 공고 확인(★).
 */
export function durunuriLine(employees: number | null, newHires: number, today: string): string {
  if (employees === null || employees < 1 || employees >= DURU_MAX_EMPLOYEES) return ''
  const rule = duruOn(today)
  const who = newHires > 0 ? `최근 1년 입사 ${newHires}명 중 ` : '새로 들어오는 직원 중 '
  return `직원 ${employees}명(10명 미만) — ${who}월 보수 ${manwonText(rule.wageUnder)} 미만은 국민연금${rule.employ === rule.pension ? ' · 고용보험' : ''} ${rule.pension}%${rule.employ === null ? '(고용보험 비율은 ★ 확인)' : ''} · 최대 ${DURU_MONTHS}개월(두루누리 · ★ 공고 확인)`
}

/**
 * D-378 올린 신고서(회사 정보 '받은 공제 · 감면 YYYY년') — 경정청구가 아직 되는 해만, 최근 해 먼저.
 * 신고서에 없는 공제는 '받을 수 있었는데 빠진 것' 일 수 있다 — 경정청구(법정신고기한부터 5년) 신호.
 */
export function reliefYears(record: ClientOpsRecord, facts: Pick<ClientFacts, 'businessType'>, today: string): ReliefYear[] {
  const kind = facts.businessType === 'individual' ? 'personal' : 'corp'
  return reliefYearsOf(customFactEntries(record), 'cf:').filter((y) => refundOpen(y.year, today, kind))
}

const returnName = (facts: Pick<ClientFacts, 'businessType'>) => (facts.businessType === 'individual' ? '종합소득세 신고서' : '법인세 신고서')

/**
 * D-378 고용 — 가장 최근 신고서에 통합고용세액공제(· 고용증대 · 사회보험료)가 없을 때.
 * 명부로 그해(작년) 인원이 늘었는지 셀 수 있으면 금액까지(그해 단가표), 못 세면 '늘었다면' 으로만. 늘지 않았으면 말하지 않는다(맞게 안 받은 것).
 */
export function employmentRefund(record: ClientOpsRecord, facts: ClientFacts, years: readonly ReliefYear[], past: RosterHeadcount | null, hasRoster = false): { line: string; won: number; year: number } {
  const y = years[0]
  if (!y) return { line: '', won: 0, year: 0 }
  const doc = `${y.year}년 ${returnName(facts)}`
  if (y.groups.has('employment')) return { line: `${doc}에 통합고용세액공제 있음 — 받고 있어요(인원을 유지하면 다음 해도)`, won: 0, year: y.year }
  if (past && past.cur.year === y.year) {
    const c = rosterCredit(record, facts, past)
    if (c && c.won > 0) return { line: `${y.year}년 평균 ${headText(past.prev.total)} → ${headText(past.cur.total)}명으로 늘었는데 ${doc}에 통합고용세액공제가 없어요 — 경정청구 검토 약 ${manwonText(c.won)}(5년 안 · ★ 세무사)`, won: c.won, year: y.year }
    return { line: '', won: 0, year: y.year }
  }
  // D-382 명부는 있는데 그해 인원 기록이 없는 옛 결과 — 명부를 다시 올리면 그해 금액까지 센다
  return { line: `${doc}에 통합고용세액공제가 없어요 — 그해 직원이 늘었다면 경정청구 검토(5년 안${hasRoster ? ' · 명부를 다시 올리면 그해 금액까지' : ''})`, won: 0, year: y.year }
}

/** 연구소 글 · 인정서 값에서 인정(설립)한 해 — '…까지' 날짜(유효기간)는 빼고 첫 날짜 */
export function labDayOf(lab: string): string | null {
  for (const m of String(lab).matchAll(/(20\d{2})[-.년]\s*(\d{1,2})[-.월]\s*(\d{1,2})\s*일?(\s*까지)?/g)) if (!m[4]) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
  return null
}
export const labYearOf = (lab: string): number | null => {
  const d = labDayOf(lab)
  return d ? Number(d.slice(0, 4)) : null
}

/** D-378 연구소 — 가장 최근 신고서에 연구 · 인력개발비 세액공제가 없을 때. 연구소가 그해 전부터 있었는지 알면 '분명' */
export function labRefund(lab: string, facts: Pick<ClientFacts, 'businessType'>, years: readonly ReliefYear[]): { line: string; sure: boolean; claimed: boolean } {
  const y = years[0]
  if (!lab || !y) return { line: '', sure: false, claimed: false }
  const doc = `${y.year}년 ${returnName(facts)}`
  if (y.groups.has('rnd')) return { line: `${doc}에 연구 · 인력개발비 세액공제 있음 — 챙기고 있어요`, sure: false, claimed: true }
  const since = labYearOf(lab)
  if (since !== null && since <= y.year) return { line: `${since}년부터 연구소가 있는데 ${doc}에 연구 · 인력개발비 세액공제가 없어요 — 연구원 인건비로 경정청구 검토(5년 안 · ★ 세무사)`, sure: true, claimed: false }
  if (since !== null && since > y.year) return { line: '', sure: false, claimed: false }
  return { line: `${doc}에 연구 · 인력개발비 세액공제가 없어요 — 그해에도 연구소가 있었다면 경정청구 검토(5년 안)`, sure: false, claimed: false }
}

/** D-378 창업감면 — 감면 기간(설립한 해부터 5년) 안 해의 신고서에 창업중소기업 세액감면이 없을 때(감면 대상으로 판정된 업체만) */
export function startupRefund(establishedAt: string, facts: Pick<ClientFacts, 'businessType'>, years: readonly ReliefYear[]): { line: string; claimed: boolean } {
  const est = Number(String(establishedAt).slice(0, 4))
  const y = est ? years.find((x) => x.year >= est && x.year <= est + 4) : undefined
  if (!y) return { line: '', claimed: false }
  const doc = `${y.year}년 ${returnName(facts)}`
  if (y.groups.has('startup')) return { line: `${doc}에 창업중소기업 세액감면 있음 — 받고 있어요`, claimed: true }
  const sme = y.groups.has('smeSpecial') ? '(중소기업 특별세액감면은 받음 — 둘 중 큰 쪽 확인)' : ''
  return { line: `${doc}에 창업중소기업 세액감면이 없어요${sme} — 그해 세금을 냈다면 경정청구 검토(5년 안 · ★ 세무사)`, claimed: false }
}

/** D-1009 들은 사정이 가리키는 상황 예시로 바로(같은 가정으로 열린다) */
const heardPath = (h: HeardNeed, record: ClientOpsRecord): string => scenarioPath(scenarioPreset(h.preset)!, record.id)

const employmentInsight: Provider = ({ record, facts, today }) => {
  const open = `/tools/employment/roster${q(record)}`
  const roster = latestEmploymentRoster(record)
  // D-1009 '청년을 뽑을 계획' 처럼 대표님이 말한 것 — 명부가 없어도 그 이야기부터(상황 예시와 같은 채용 진단)
  const heard = heardHiring(record, facts, today)
  // D-378 올린 신고서에 통합고용세액공제가 없으면 — 명부로 그해 인원을 세면 경정청구 금액까지
  const years = reliefYears(record, facts, today)
  if (!roster) {
    const refund = employmentRefund(record, facts, years, null)
    // D-391 원천세 신고서로 그달 근로자 수를 알면 — 명부가 없어도 몇 명 회사인지 먼저 보여 준다
    const wh = customFactValue(record, '원천세 신고 인원')
    // D-402 반년 넘게 지난 달 신고서면 지금 인원과 다를 수 있다 — 최근 달 것을 다시 받도록
    const whAsOf = record.factMeta?.['cf:원천세 신고 인원']?.asOf ?? ''
    const whOld = /^\d{4}-\d{2}$/.test(whAsOf) && (Number(today.slice(0, 4)) - Number(whAsOf.slice(0, 4))) * 12 + Number(today.slice(5, 7)) - Number(whAsOf.slice(5, 7)) > 6
    // D-403 원천세 신고서 여러 달 — 작년 같은 달보다 늘었으면 통합고용세액공제를 볼 때
    const yoy = yearOverYear(customFactValue(record, '원천세 인원 추이'))
    const yoyLine = yoy ? `원천세 신고 인원 ${yoy.before.ym} ${yoy.before.n}명 → ${yoy.now.ym} ${yoy.now.n}명(${yoy.now.n - yoy.before.n >= 0 ? '+' : ''}${yoy.now.n - yoy.before.n})${yoy.now.n > yoy.before.n ? ' — 늘었어요, 명부로 통합고용세액공제 확인' : ''}` : ''
    if (heard)
      return {
        key: 'employment',
        label: '고용지원금',
        tone: 'maybe',
        headline: heard.headline,
        detail: [heard.detail, refund.line, yoyLine, durunuriLine(facts.employeeCount, 0, today)].filter(Boolean).join(' · '),
        missing: heard.missing,
        openPath: heardPath(heard, record),
        openLabel: '상황 예시로 보기',
        action: null,
        heard: heard.say,
      }
    return { key: 'employment', label: '고용지원금', tone: 'need', headline: '4대보험 가입자 명부를 올리면 직원별 지원금 후보를 바로 봐요', detail: [refund.line, yoyLine, wh && !yoyLine ? `원천세 신고서 ${wh}${whOld ? ' — 반년 넘었어요, 최근 달 신고서로 다시' : ''}` : '', '청년 · 고령 · 신규 입사 후보와 청년도약 참여신청 기한, 통합고용세액공제 예상까지.', durunuriLine(facts.employeeCount, 0, today)].filter(Boolean).join(' · '), missing: ['4대보험 가입자 명부'], openPath: open, openLabel: '명부 진단', action: null }
  }
  // 청년도약 참여신청 기한만 센다 — 명부 결과에는 다른 지원금의 '놓치면 끝나는 기한' 도 같이 붙는다
  const hard = roster.deadlines.filter((d) => d.hard && d.title.startsWith('청년도약 참여신청')).length
  // 미청구 지원금 발굴 요약(명부 화면이 같이 실어 둔 값 — 예전 결과에는 없다)
  const unclaimedLine = unclaimedCardLine((roster.data as { unclaimed?: unknown } | null)?.unclaimed, today)
  // 정년 도래 예측 요약(명부 화면이 같이 실어 둔 값 — 예전 결과에는 없다) · 그 뒤 정년 칸이 바뀌었으면 '다시 진단' 으로
  const retireLine = retireCardLine((roster.data as { retire?: unknown } | null)?.retire, today, customFactValue(record, '정년 · 계속고용'))
  // D-191: 명부 진단이 계산한 최대 예상 지원금 — 저장된 값, 옛 결과는 요약 글의 '최대 n만원'
  const saved = (roster.data as { subsidyTotal?: unknown } | null)?.subsidyTotal
  const fromText = /최대\s*([\d,]+)\s*만원/.exec(roster.summary)?.[1]
  const old = typeof saved === 'number' && saved > 0 ? saved : fromText ? Number(fromText.replace(/,/g, '')) * 10_000 : 0
  // D-334 저장된 후보 수가 있으면 지금 규칙표 · 회사 지역 금액으로 다시 센다(예전 결과의 계속고용 720만이 남지 않게).
  //        주소를 모르면(수도권 금액으로 셈) 명부 화면에서 고른 소재지 금액이 더 클 수 있어 둘 중 큰 쪽
  const rows = (roster.data as { subsidySummary?: unknown } | null)?.subsidySummary
  const empSido = placeOf(facts.address).sido
  const fresh = Array.isArray(rows) ? rosterSubsidyTotal(rows as { key: string; candidateCount?: number }[], empSido ? (['서울', '경기', '인천'].includes(empSido) ? '수도권' : '비수도권') : null) : 0
  const total = fresh > 0 ? (empSido ? fresh : Math.max(fresh, old)) : old
  // 통합고용세액공제 — 명부 화면에서 사람이 넣어 계산한 값이 먼저(D-232), 없으면 명부 날짜로 센 인원으로(D-302). 둘 다 없으면 새로 들어온 직원 수로 '점검해 볼 만함'
  const data = roster.data as { estimate?: { computable?: unknown; creditTotal?: unknown; incTotal?: unknown }; counts?: { newHireCount?: unknown; seniorCount?: unknown }; headcount?: unknown; headcountPast?: unknown } | null
  const typed = data?.estimate?.computable === true && typeof data.estimate.creditTotal === 'number' && data.estimate.creditTotal > 0 ? data.estimate.creditTotal : 0
  const hc = typed > 0 ? null : headcountOf(data?.headcount)
  const fromRoster = hc ? rosterCredit(record, facts, hc) : null
  const credit = typed > 0 ? typed : (fromRoster?.won ?? 0)
  const newHires = typeof data?.counts?.newHireCount === 'number' ? data.counts.newHireCount : 0
  const candidates = roster.verdict === 'candidates'
  // 지원금 후보가 없고 세액공제만 있으면 제목 · 금액 줄이 금액을 말한다 — 설명 칸은 어떻게 셌는지만(같은 금액을 세 번 쓰지 않게)
  const creditHeadline = !candidates && credit > 0
  const creditLine =
    typed > 0
      ? creditHeadline
        ? '명부 진단 화면에서 계산한 값 · 1차 추정 · 세무사 확인'
        : `통합고용세액공제 예상 약 ${manwonText(typed)}(1차 추정 · 세무사 확인)`
      : fromRoster
        ? [creditHeadline ? fromRoster.basis : fromRoster.line, ...fromRoster.assumptions.slice(0, 1)].join(' · ')
        : newHires > 0
          ? `최근 1년 새로 들어온 직원 ${newHires}명 — 전년 직원 수를 넣으면 통합고용세액공제도 계산해요`
          : ''
  // D-330 개편표면 '1년 차 · 3년' 을 같이 — 1년 차만 보면 혜택이 작아 보였다
  const three = typed > 0 ? 0 : (fromRoster?.threeYear ?? 0)
  const creditText = three > 0 ? `세액공제 1년 차 약 ${manwonText(credit)} · 3년 약 ${manwonText(three)}` : `세액공제 약 ${manwonText(credit)}`
  // D-378 신고서에 빠진 통합고용세액공제(그해 늘어난 인원 · 그해 단가) — 금액이 나오면 맨 앞 · 제안할 거리
  const refund = employmentRefund(record, facts, years, headcountOf(data?.headcountPast), true)
  const refundText = refund.won > 0 ? `경정청구 약 ${manwonText(refund.won)}(${refund.year}년분)` : ''
  const amount =
    candidates && total > 0
      ? `최대 ${manwonText(total)} 검토(1차 추정)${credit > 0 ? ` + ${creditText}` : ''}${refundText ? ` + ${refundText}` : ''}`
      : credit > 0
        ? `${creditText}(1차 추정)${refundText ? ` + ${refundText}` : ''}`
        : refundText
          ? `${refundText} · 1차 추정`
          : undefined
  // 명부로 볼 것이 없는데 뽑을 계획 · 사정을 들었으면 그 이야기로(명부 판정이 있으면 설명에 한 줄). 정년은 명부에 생년월일이 있으니 명부가 먼저다
  if (heard && heard.preset !== 'emp-retire-keep' && !candidates && refund.won <= 0 && credit <= 0)
    return { key: 'employment', label: '고용지원금', tone: 'maybe', headline: heard.headline, detail: [heard.detail, `명부 진단 · ${roster.verdictLabel || roster.title}`, unclaimedLine, retireLine, creditLine, refund.line].filter(Boolean).join(' · '), missing: [], openPath: heardPath(heard, record), openLabel: '상황 예시로 보기', action: null, heard: heard.say }
  const first = hard ? `청년도약 참여신청 기한 ${hard}명 — 지나면 신청 불가` : (roster.summary.split('\n')[1] ?? '').replace(/^·\s*/, '')
  return {
    amount,
    key: 'employment',
    label: '고용지원금',
    // 지원금 후보가 없어도 세액공제가 나오는 업체는 제안할 거리가 있다(검토해 볼 만함) · 신고서에 빠진 공제 금액이 나오면 바로 제안
    tone: candidates || refund.won > 0 ? 'good' : credit > 0 ? 'maybe' : 'no',
    headline: !candidates && refund.won > 0 ? `${refund.year}년 신고서에 통합고용세액공제가 빠졌어요 — 경정청구로 돌려받을 수 있어 보여요` : creditHeadline ? '직원이 늘어 통합고용세액공제를 받을 수 있어 보여요' : roster.verdictLabel || roster.title,
    // D-336 2025년 이후 창업이면 세액공제와 창업감면을 같은 해 함께 못 받을 수 있다 — 금액을 볼 때 같이 알린다
    detail: [refund.won > 0 ? refund.line : '', first.startsWith('[') ? '' : first, heard?.headline ?? '', unclaimedLine, retireLine, creditLine, refund.won > 0 ? '' : refund.line, credit > 0 && startupCreditOverlap(facts.establishedAt) === 'excluded' ? '2025년 이후 창업 — 창업감면과 같은 해 함께 못 받을 수 있어 큰 쪽 선택(★ 세무사)' : '', seniorRuleLine(record, data?.counts?.seniorCount, empSido), durunuriLine(facts.employeeCount, newHires, today)].filter(Boolean).join(' · '),
    missing: [],
    openPath: open,
    openLabel: '명부 진단 보기',
    action: candidates ? `고용지원금 — ${roster.verdictLabel}` : refund.won > 0 ? `통합고용세액공제 — ${refund.year}년분 경정청구 세무사와 검토` : credit > 0 ? '통합고용세액공제 — 세무사와 신고 확인' : null,
  }
}

/** D-191 연구소 도구가 붙인 가장 최근 세액공제 계산(연간 · 원) — 없으면 0 */
function labCreditOf(record: ClientOpsRecord): number {
  for (const r of record.toolResults) {
    if (r.toolKey !== 'labcare') continue
    const d = r.data as { kind?: unknown; estimate?: { annual?: unknown } } | null
    if (d?.kind === 'tax' && typeof d.estimate?.annual === 'number' && d.estimate.annual > 0) return d.estimate.annual
  }
  return 0
}

const labInsight: Provider = ({ record, facts, today }) => {
  const open = `/tools/labcare${q(record)}`
  // D-618 '연구소 설립 가능성' 은 설립 가능성 체크 화면으로 바로(예전에는 모듈 첫 화면 → 고객사 등록 창)
  const assessOpen = `/tools/labcare/assessment${q(record)}`
  // D-340 회사 정보 글 · 올린 인정서 둘 다('없음' 글은 아님)
  const lab = researchLabOf(record)
  if (lab) {
    // D-232: 연구소가 있으면 '연구개발비 세액공제를 챙겼나' 가 다음 제안이다(못 받은 해는 경정청구 5년) — 계산이 붙어 있으면 그 금액
    const credit = labCreditOf(record)
    const taxOpen = `/tools/labcare/tax${q(record)}`
    // D-378 올린 신고서에 연구 · 인력개발비 세액공제가 없으면(연구소가 그해 전부터 있었으면 분명) — 맨 앞 줄 · 바로 제안
    const refund = labRefund(lab, facts, reliefYears(record, facts, today))
    if (credit > 0)
      return {
        key: 'labcare',
        label: '연구소',
        tone: 'good',
        headline: refund.sure ? `연구소가 있는데 신고서에 연구개발비 세액공제가 없어요 — 연간 약 ${manwonText(credit)}` : `연구소가 있어요 — 연구개발비 세액공제 연간 약 ${manwonText(credit)}`,
        // D-380 경정청구 줄이 '…년부터 연구소가 있는데' 로 이미 말하면 인정서 글은 빼서 짧게
        detail: [refund.line, refund.sure ? '' : String(lab), refund.claimed || refund.line ? '' : '신고 때 빠졌으면 지난 5년 경정청구 확인(★ 세무사)'].filter(Boolean).join(' · '),
        missing: [],
        openPath: taxOpen,
        openLabel: '세액공제 계산 보기',
        action: refund.sure ? '연구소 — 연구개발비 세액공제 경정청구 세무사와 검토' : '연구소 — 연구개발비 세액공제 챙기기',
        amount: `세액공제 연간 약 ${manwonText(credit)}`,
      }
    if (refund.sure)
      return { key: 'labcare', label: '연구소', tone: 'good', headline: '연구소가 있는데 신고서에 연구개발비 세액공제가 없어요 — 경정청구 검토', detail: [refund.line, '연구원 인건비를 넣으면 돌려받을 금액을 바로 계산해요'].join(' · '), missing: ['연구원 인건비(연)'], openPath: taxOpen, openLabel: '세액공제 계산', action: '연구소 — 연구개발비 세액공제 경정청구 세무사와 검토' }
    return { key: 'labcare', label: '연구소', tone: 'maybe', headline: '연구소(전담부서)가 있어요 — 연구개발비 세액공제를 챙겼는지 볼 때', detail: [refund.line, String(lab), '연구원 인건비를 넣으면 연간 공제액을 바로 계산해요'].filter(Boolean).join(' · '), missing: ['연구원 인건비(연)'], openPath: taxOpen, openLabel: '세액공제 계산', action: '연구소 — 연구개발비 세액공제 확인' }
  }
  const last = latestToolResult(record, 'labcare')
  // D-619 붙여 둔 것이 설립 가능성 체크이고 답을 알면(같이 붙은 답 · 이 브라우저의 답) 아래 판정 줄로 —
  // 예전에는 붙이고 나면 카드가 판정 이름만 보여 모듈 맨 위 '지금 판정' 과 다른 글이었다. 답을 모르는 예전 결과만 붙인 글 그대로.
  const lastIsAssess = (last?.data as { kind?: unknown } | null)?.kind === 'assess'
  const picked = savedAssessFor(record)
  const fe = clientLabFeasibility(record, new Date(`${today}T00:00:00`), picked.saved)
  // 후보자까지 적어 판정이 나온 답인가 — 그러면 아래 '연구개발비' 안내보다 판정이 먼저다(모듈에서 답한 것이 카드에 같은 글로)
  const answered = picked.from !== 'none' && !candidatesUntouched(fe.form)
  if (last && !(lastIsAssess && picked.from !== 'none')) {
    // D-191: 세액공제 계산 결과가 붙어 있으면 연간 금액
    const d = last.data as { kind?: unknown; estimate?: { annual?: unknown } } | null
    const annual = d?.kind === 'tax' && typeof d.estimate?.annual === 'number' ? d.estimate.annual : 0
    return { key: 'labcare', label: '연구소', tone: /가능|추천/.test(last.verdictLabel) ? 'good' : 'maybe', headline: last.verdictLabel || last.title, detail: last.summary.split('\n')[0] ?? '', missing: [], openPath: open, openLabel: '연구소 진단 보기', action: null, amount: annual > 0 ? `세액공제 연간 약 ${manwonText(annual)}` : undefined }
  }
  // D-419 연구소는 없는데 재무제표에 연구개발비가 있으면 — 연구소(전담부서)를 만들면 연구 · 인력개발비 세액공제 대상(인정 뒤 지출분부터)
  const rnd = customFactValue(record, '연구개발비')
  if (rnd && !answered) {
    const amt = rnd.replace(/\s*\([^)]*\)\s*$/, '')
    const pct = /매출의\s*[\d.]+%/.exec(rnd)?.[0] ?? ''
    return {
      key: 'labcare',
      label: '연구소',
      tone: 'maybe',
      headline: `연구개발비를 쓰는데(${amt}${pct ? ` · ${pct}` : ''}) 연구소가 없어요 — 연구소(전담부서)를 만들면 연구 · 인력개발비 세액공제 대상`,
      // D-1000 창업 3년 특례가 반년 안에 끝나면 그 근거 한 줄도(오늘 줄 왜 지금과 같은 판정에서)
      detail: ['연구 인력(학위 · 경력)과 독립된 연구 공간이 있으면 인정받을 수 있어요 · 세액공제는 인정 뒤 쓴 연구개발비부터(★ 세무사)', fe.line.soon?.card ?? ''].filter(Boolean).join(' · '),
      missing: ['연구 인력(학위 · 경력)', '연구 공간'],
      openPath: assessOpen,
      openLabel: '연구소 설립 가능성',
      action: '연구소 — 연구개발비가 있어 설립 검토',
      // D-1000 창업 3년 특례가 반년 안에 끝나면 — 왜 지금(글은 모듈 한 줄과 같은 판정에서)
      ...(fe.line.soon ? { soon: { on: fe.line.soon.on, why: fe.line.soon.why, customer: fe.line.soon.customer } } : {}),
    }
  }
  // D-618 연구소가 없고 붙여 둔 결과도 없으면 — 모듈의 설립 가능성 체크와 같은 규칙 · 같은 입력으로 판정한다.
  // (예전에는 직원 수만 보는 따로 된 줄이라, 같은 업체가 카드 · AI 도우미 · 모듈에서 서로 다른 말을 들었다)
  // 모듈에 답해 둔 것이 있으면 그 답 그대로 — 그래서 모듈 화면 맨 위 '지금 판정' 과 글자까지 같다.
  // D-619 답은 이 브라우저 것과 업체 기록에 붙인 것(다른 기기 · 다른 사람이 붙인 것 포함) 가운데 새것.
  const { line } = fe
  // D-1111 아직 답한 것이 없을 때 먼저 권하는 것은 만드는 일 · 기술이 있는 회사에만(직원 수만 보면 분식집 · 편의점까지 모두 같은 추천이 된다)
  const fit = line.tone === 'need' ? labFit(record, today) : null
  const pick = !!fit?.ok && facts.employeeCount !== null && facts.employeeCount >= 2
  // 모듈에서 후보자를 적기 시작했으면 근거가 없어도 그 답을 마저 채우게 둔다
  const quiet = !!fit && !fit.ok && !answered
  return {
    key: 'labcare',
    label: '연구소',
    tone: pick ? 'maybe' : line.tone,
    ...(pick && fit?.because ? { because: fit.because } : {}),
    ...(quiet ? { quiet: true } : {}),
    headline: line.headline,
    detail: line.detail,
    missing: line.needs,
    openPath: assessOpen,
    openLabel: '연구소 설립 가능성',
    action: line.tone === 'good' ? `연구소 — ${line.verdict}` : null,
    // D-1000 창업 3년 특례가 반년 안에 끝나면 — 모듈 한 줄(labVerdictLine)이 정한 그대로(글은 이미 detail 에)
    ...(line.soon ? { soon: { on: line.soon.on, why: line.soon.why, customer: line.soon.customer } } : {}),
  }
}

const cretopInsight: Provider = ({ record }) => {
  const open = `/tools/cretop${q(record)}`
  const last = latestToolResult(record, 'cretop')
  if (!last) return { key: 'cretop', label: '크레탑', tone: 'need', headline: '크레탑 기업종합보고서를 올리면 재무 · 신용 · 영업 전략을 바로 봐요', detail: '매출 · 이익 · 부채도 회사 정보에 저절로 들어가요.', missing: ['크레탑 기업종합보고서'], openPath: open, openLabel: '크레탑 분석기', action: null }
  return { key: 'cretop', label: '크레탑', tone: 'done', headline: last.verdictLabel || last.title, detail: last.summary.split('\n').find((l) => l.trim()) ?? '', missing: [], openPath: last.openPath || open, openLabel: '크레탑 분석 보기', action: null }
}

/*
 * D-232 절세 — 절세 설계 엔진(세금 계산기 9종 식 그대로)으로 업체 숫자에서 바로 나오는 금액까지.
 *  - 가지급금 잔액이 있으면: 07 가지급금 계산기로 해마다 손해 → 가능성 높음(지금 새는 돈).
 *  - 대표 취임일 · 월 급여가 있으면: 02 퇴직급여 한도 · 03 퇴직소득세 → 검토해 볼 만함.
 *  - D-233 월 급여 · 주주명부 · 배당 가능한 이익이 있으면: 세후 1억을 더 가져갈 때 급여 올리기 vs 배당(01 · 03 식) — 차이 100만원 넘을 때만.
 *  - 숫자가 없으면 짐작하지 않는다(예전처럼 '찾아볼 수 있어요' + 받을 것).
 *  - light(고객 관리 카드 띠) — 판정 색만 필요해 계산은 건너뛴다(가지급금이 있으면 가능성 높음 · 같은 답).
 */
/** D-233 급여 vs 배당을 견줄 금액 — 상황 예시 '대표가 1억 가져오기'(tax-cash-1e)와 같은 세후 1억 */
const PAY_COMPARE = 100_000_000

/**
 * D-374 개인사업자 — '주주명부 · 대표 급여를 알면' 대신 법인전환 검토. 사업소득(소득금액증명 · 직접 적은 순이익)으로
 * 지금 종합소득세 vs 법인(이익 전부 대표 급여 — 부풀리지 않게)을 세금 계산기 식 그대로. 회사에 남겨 두는 경우는 설명 칸에(나중에 배당세).
 */
function convertInsight(record: ClientOpsRecord, facts: ClientFacts, today: string): Insight {
  const preset = scenarioPreset('calc-t9-convert')
  const open = preset ? scenarioPath(preset, record.id) : `/tools/tax${q(record)}`
  const base = { key: 'tax', label: '법인전환 검토', openPath: open, openLabel: '법인전환 계산' }
  const income = businessIncomeOf(record, today)
  const r = income > 0 ? convertCompare(income) : null
  // 사업소득을 아는데 0 이하(결손)면 '올리면' 이 아니라 '줄일 세금이 없어요'
  if (!r && facts.netIncome && !facts.netIncome.estimated && facts.netIncome.won <= 0) return { ...base, tone: 'no', headline: '사업소득이 0 이하예요 — 법인전환으로 줄일 세금이 없어요', detail: `사업소득 ${facts.netIncome.won < 0 ? `△${manwonText(-facts.netIncome.won)}` : '0원'}${facts.netIncome.asOf ? `(${facts.netIncome.asOf.slice(0, 4)})` : ''}`, missing: [], action: null }
  if (!r) return { ...base, tone: 'need', headline: '개인사업자 — 사업소득(소득금액증명)을 올리면 법인으로 바꿀 때 세금 차이를 바로 계산해요', detail: '지금 종합소득세 vs 법인세 + 대표 급여 세금 — 세금 계산기 식 그대로', missing: ['소득금액증명'], action: null }
  // D-431 같은 해 '사업소득 추이'(소득금액증명 두 해 — D-421)가 있으면 성장률을 함께 · 빠르게 늘면 내년에 다시 보라는 한 줄(새 계산 없음)
  const pg = /^(20\d{2})년[^(]*\([^)]*?(\d{4})년보다\s*([+-]?\d+)%\)/.exec(customFactValue(record, '사업소득 추이'))
  const pgOk = !!pg && (facts.netIncome?.asOf ?? '').startsWith(pg[1])
  const growth = pgOk && pg ? `${pg[2]}년보다 ${pg[3]}%` : ''
  const fast = pgOk && pg && Number(pg[3]) >= 20 ? `사업소득이 1년에 ${Number(pg[3])}% 늘고 있어요 — 이 흐름이면 내년엔 차이가 커질 수 있어요(내년 소득금액증명으로 다시 계산)` : ''
  const how = `사업소득 ${manwonText(income)}${growth ? `(${growth})` : ''} · 지금 종합소득세 약 ${manwonText(r.personal)} → 법인(대표 급여 월 ${manwonText(r.all.monthly)}) 약 ${manwonText(r.all.total) || '0원'}`
  const keep = r.keep.monthly !== r.all.monthly ? `회사에 ${manwonText(r.keep.kept)} 남겨 두면 올해 세금 약 ${manwonText(r.keep.total)}(나중에 가져가면 배당세)` : ''
  const note = '4대보험 · 법인 운영비 · 전환 비용은 빼고 세금만 · 세무사 확인'
  // 성실신고확인 대상(업종별 매출 기준)이면 맨 앞에 — 법인전환을 검토하는 가장 흔한 계기
  const rev = facts.revenue && !facts.revenue.estimated ? facts.revenue.won : 0
  const diligent = diligentLine(rev, [facts.industryText, record.businessCategory, record.businessItem].filter(Boolean).join(' '), manwonText)
  if (diligent) {
    const tone: InsightTone = r.saving > 0 ? 'good' : 'maybe'
    return { ...base, tone, headline: r.saving >= CONVERT_MIN ? '법인으로 바꾸면 — 이익을 다 가져가도 세금이 줄어요' : '성실신고확인 구간 — 법인전환을 같이 검토할 때', detail: [diligent, how, keep, note].filter(Boolean).join(' · '), missing: [], action: '법인전환 — 세무사와 시점 · 방법(현물출자 · 사업양수도) 확인', ...(r.saving > 0 ? { amount: `1년 약 ${manwonText(r.saving)} 덜 냄` } : {}) }
  }
  if (r.saving >= CONVERT_MIN)
    return { ...base, tone: 'good', // 금액은 바로 아래 초록 줄(amount)에 — 머리글에 같은 숫자를 두 번 쓰지 않는다
      headline: '법인으로 바꾸면 — 이익을 다 가져가도 세금이 줄어요', detail: [how, keep, note].filter(Boolean).join(' · '), missing: [], action: '법인전환 — 세무사와 시점 · 방법(현물출자 · 사업양수도) 확인', amount: `1년 약 ${manwonText(r.saving)} 덜 냄` }
  if (r.saving > 0) return { ...base, tone: 'maybe', headline: `지금은 법인으로 바꿔도 1년 약 ${manwonText(r.saving)} 차이 — 아직 작아요`, detail: [fast, how, keep, note].filter(Boolean).join(' · '), missing: [], action: null }
  return { ...base, tone: 'no', headline: '지금 사업소득이면 개인이 세금이 더 적어요 — 법인전환은 아직', detail: [fast, how, note].filter(Boolean).join(' · '), missing: [], action: null }
}

const taxInsight: Provider = ({ record, facts, today, light }) => {
  // D-374 개인사업자에게는 주주명부 · 대표 급여가 없다 — 법인전환 검토로
  if (facts.businessType === 'individual') return convertInsight(record, facts, today)
  const open = `/tools/tax${q(record)}`
  const hasShares = record.shareholderRegister.length > 0
  const filled = Object.values(record.taxProfile ?? {}).filter((v) => String(v).trim() !== '').length
  if (!hasShares && filled === 0 && !heardTax(record, { loan: false, shares: false, salary: false, ceoStart: false, statements: false }).length) return { key: 'tax', label: '절세 설계', tone: 'need', headline: '주주명부 · 대표 급여를 알면 급여 · 배당 · 퇴직금 절세를 계산해요', detail: '', missing: ['주주명부', '대표 급여'], openPath: open, openLabel: '절세 설계', action: null }
  const { profile, filledKeys } = filledTaxProfile(record, today)
  const p = viewProfile(profile)
  const preset = (id: string) => `${open}&preset=${id}`
  const found: { tone: InsightTone; headline: string; short: string; amount: string; action: string | null; openPath: string; openLabel: string; note: string; heard?: HeardNeed }[] = []
  if (p.loanBalance > 0) {
    const loan = light ? null : loanPlan(p)
    const year = loan?.ok ? loan.yearLoss : 0
    found.push({
      tone: 'good',
      // 금액은 바로 아래 초록 줄(amount)에 — 머리글에 같은 숫자를 두 번 쓰지 않는다
      headline: year > 0 ? `가지급금 ${manwonText(p.loanBalance)} — 그대로 두면 인정이자 · 세금으로 해마다 새요` : `가지급금 ${manwonText(p.loanBalance)} — 정리하는 길을 찾아볼 때`,
      short: year > 0 ? `가지급금 해마다 약 ${manwonText(year)} 손해` : `가지급금 ${manwonText(p.loanBalance)}`,
      amount: year > 0 ? `해마다 약 ${manwonText(year)} 손해` : '',
      action: '가지급금 정리 — 갚는 가장 싼 길 찾기',
      openPath: preset('tax-loan'),
      openLabel: '가지급금 정리 설계',
      note: p.monthlySalary > 0 ? '' : '대표 급여를 모르면 한계세율을 낮게 잡아 손해가 작게 나와요',
    })
  }
  if (!light && p.ceoStartDate && p.monthlySalary > 0) {
    const ret = retirePlan(p, today)
    if (ret.ok && ret.limit > 0)
      found.push({
        tone: 'maybe',
        headline: `대표 퇴직금 — 지금 한도까지 받으면 세후 약 ${manwonText(ret.net)}`,
        short: `퇴직금 한도 약 ${manwonText(ret.limit)}`,
        amount: `퇴직금 한도 약 ${manwonText(ret.limit)}`,
        action: null,
        openPath: preset('tax-retire'),
        openLabel: '퇴직금 설계',
        note: filledKeys.includes('ceoStartDate') ? '취임일은 설립일로 보고 계산' : '',
      })
  }
  // D-233 급여 vs 배당 — 상황 예시 '대표가 1억 가져오기' 와 같은 세후 1억 · 같은 경로 식. 지금 급여 · 주주명부 · 배당 가능한 이익을 알 때만(짐작하지 않음)
  if (!light && p.monthlySalary > 0 && hasShares && p.retainedEarnings > 0) {
    const reg = record.shareholderRegister
    const { salary, dividend } = salaryOrDividend(p, reg, shareValueOf(p, reg), PAY_COMPARE, today)
    const gap = salary.ok && dividend.ok ? Math.abs(salary.netBurden - dividend.netBurden) : 0
    if (gap >= 1_000_000) {
      const cheaper = dividend.netBurden < salary.netBurden ? '배당' : '급여'
      const subj = cheaper === '배당' ? '배당이' : '급여가'
      found.push({
        tone: 'maybe',
        headline: `대표가 1억 더 가져간다면 — ${cheaper} 쪽이 세금이 덜 나와요`,
        short: `세후 1억이면 ${subj} 약 ${manwonText(gap)} 덜 냄`,
        amount: `세후 1억 기준 약 ${manwonText(gap)} 덜 냄`,
        action: null,
        openPath: preset('tax-cash-1e'),
        openLabel: '1억 가져오기 설계',
        note: `급여 올리기 순부담 ${manwonText(salary.netBurden) || '0원'} · 배당 순부담 ${manwonText(dividend.netBurden) || '0원'} · 주식 · 퇴직금까지 견주면 더 싼 길이 있을 수 있어요`,
      })
    }
  }
  // D-1009 대표님이 말한 가지급금 · 퇴직금 · 자녀 지분 — 숫자를 아직 몰라도(계산이 난 것 뒤에 · 금액은 지어내지 않는다)
  for (const h of heardTax(record, { loan: String(profile.loanBalance ?? '').trim() !== '', shares: hasShares, salary: p.monthlySalary > 0, ceoStart: !!p.ceoStartDate && (p.monthlySalary > 0 || !filledKeys.includes('ceoStartDate')), statements: hasDocNamed(record, '재무제표', today) }))
    found.push({ tone: 'maybe', headline: h.headline, short: `말씀하신 ${h.label}`, amount: '', action: null, openPath: heardPath(h, record), openLabel: '상황 예시로 보기', note: h.detail, heard: h })
  const top = found[0]
  if (!top) {
    const lack = [!hasShares ? '주주명부' : '', p.monthlySalary > 0 ? '' : '대표 급여'].filter(Boolean)
    // light(카드 띠)는 계산을 건너뛰었다 — 계산할 숫자(취임일 · 급여 / 급여 · 주주명부 · 배당 가능한 이익)가 있으면 전체 판정과 같은 색
    const skipped = !!light && ((!!p.ceoStartDate && p.monthlySalary > 0) || (p.monthlySalary > 0 && hasShares && p.retainedEarnings > 0))
    // D-238: 계산해 낸 것이 없는데 주주명부나 대표 급여까지 없으면 '검토해 볼 만함' 이 아니라 '정보가 더 필요해요' — 근거 없이 먼저 제안할 것에 올리지 않는다
    return { key: 'tax', label: '절세 설계', tone: lack.length && !skipped ? 'need' : 'maybe', headline: `절세 현황 ${filled}칸${hasShares ? ` · 주주 ${record.shareholderRegister.length}명` : ''} — ${lack.length ? `${josa(lack.join(' · '), '을/를')} 알면 절세 금액을 계산해요` : '원하는 결과로 절세 방법을 찾아볼 수 있어요'}`, detail: '', missing: lack, openPath: open, openLabel: '절세 설계 열기', action: null }
  }
  const others = found.slice(1).map((f) => f.short)
  return {
    key: 'tax',
    label: '절세 설계',
    tone: top.tone,
    headline: top.headline,
    detail: [others.length ? `그 밖에 · ${others.join(' · ')}` : '', top.note, top.heard ? '실행 전 세무사 검토' : '세금 계산기 식 그대로 · 실행 전 세무사 검토'].filter(Boolean).join(' · '),
    missing: top.heard ? top.heard.missing : [!hasShares ? '주주명부' : '', p.monthlySalary > 0 ? '' : '대표 급여'].filter(Boolean),
    openPath: top.openPath,
    openLabel: top.openLabel,
    action: top.action,
    amount: top.amount || undefined,
    ...(top.heard ? { heard: top.heard.say } : {}),
  }
}

/**
 * 맞춤 추천에 들어오는 모듈 — 위에서부터. 새 모듈을 들이면 판정 함수를 여기에 더한다.
 * (요금제에 없는 모듈은 화면이 뺀다 — 키가 기능 권한 키와 같다)
 */
// D-170: 기업인증 — 기업인증 Core 판정 그대로(업체 사정 칩은 화면에서 더 정확해진다)
const certInsight: Provider = ({ record, today }) => {
  const c = certInsightOf(record, today)
  return { key: 'cert-os', label: '기업인증', tone: c.tone, headline: c.headline, detail: c.detail, missing: c.missing, openPath: `/tools/cert-os${q(record)}`, openLabel: '인증 한눈에', action: null, ...(c.tone === 'need' && !labFit(record, today).ok ? { quiet: true } : {}) }
}

export const INSIGHT_PROVIDERS: { key: string; run: Provider }[] = [
  { key: 'grants', run: grantsInsight },
  { key: 'policy-funding', run: policyInsight },
  { key: 'employment', run: employmentInsight },
  { key: 'startup-tax', run: startupInsight },
  { key: 'labcare', run: labInsight },
  { key: 'cert-os', run: certInsight },
  { key: 'cretop', run: cretopInsight },
  { key: 'tax', run: taxInsight },
]

const TONE_RANK: Record<InsightTone, number> = { good: 0, maybe: 1, done: 2, need: 3, no: 4 }

/** 줄 차례 — 판정이 좋은 것 먼저 · 이미 진행 중이거나 얼마 전에 나온 것은 새로 제안할 것들 뒤로(D-1066) */
const orderOf = (x: Pick<Insight, 'tone' | 'busy'>): number => TONE_RANK[x.tone] + (x.busy && isPick(x) ? 1.5 : 0)

/** D-238: 붙인 결과가 있으면 '지난번' 한 줄 — 판정 글이 이미 그 결과(크레탑 · 연구소 진단)면 같은 말을 두 번 쓰지 않는다 */
function withLast(ins: Insight, record: ClientOpsRecord): Insight {
  if (ins.key === 'grants') return ins
  const last = latestToolResult(record, ins.key)
  if (!last) return ins
  const label = (last.verdictLabel || last.title).trim()
  if (!label || label === ins.headline.trim()) return ins
  return { ...ins, last: { label, at: last.createdAt } }
}

/** 업체 하나 → 모듈별 판정(좋은 것 먼저). 한 모듈이 실패해도 나머지는 보인다 */
export function buildInsights(record: ClientOpsRecord, today: string, notices: readonly GrantNotice[], usable: (key: string) => boolean = () => true, light = false): Insight[] {
  const base = clientFacts(record, new Date(`${today}T00:00:00`))
  // 업종 칸이 비어 있으면 사업자등록증의 업태 · 종목으로(서류만 올려도 판정이 나오게)
  const facts = base.industryText ? base : { ...base, industryText: [record.businessCategory, record.businessItem].map((v) => (v ?? '').trim()).filter(Boolean).join(' · ') }
  const ctx: InsightContext = { record, today, facts, notices, light }
  const out: Insight[] = []
  for (const p of INSIGHT_PROVIDERS) {
    if (!usable(p.key)) continue
    try {
      const r = p.run(ctx)
      if (r) out.push(withLast(r, record))
    } catch {
      // 한 모듈 엔진이 이 업체 값으로 실패해도 맞춤 추천 전체가 멈추지 않는다
    }
  }
  return out.map((x, i) => ({ x, i })).sort((a, b) => orderOf(a.x) - orderOf(b.x) || a.i - b.i).map((v) => v.x)
}

/* ------------------------------------------------------------------ */
/* D-190 먼저 제안할 것 — 업체 상세 맨 위 · 고객 관리 카드 · 추천 많은 순        */
/* ------------------------------------------------------------------ */

/** 제안할 만한 판정인가 — 가능성 높음 · 검토해 볼 만함만(분석 있음 · 정보 더 필요 · 어려움은 제안이 아니다) */
export const isPick = (i: Pick<Insight, 'tone'>): boolean => i.tone === 'good' || i.tone === 'maybe'

/** 새로 제안할 것인가 — 판정이 좋고, 이미 진행 중이거나 얼마 전에 나온 것이 아니다(D-1066) */
export const isOffer = (i: Pick<Insight, 'tone' | 'busy'>): boolean => isPick(i) && !i.busy

/**
 * D-345 서류를 올린 직후 — 올리기 전에는 '정보가 더 필요해요'(또는 없던) 모듈이 이번에 판정이 난 것.
 * 맞춤 추천 맨 위 '먼저 제안할 것' 과 별개로, 방금 올린 서류가 무엇을 열었는지 바로 보이게. 판정이 좋은 것 먼저(after 순서 그대로)
 */
export function insightChanges(before: readonly Insight[], after: readonly Insight[]): Insight[] {
  const was = new Map(before.map((i) => [i.key, i]))
  // 정보 필요 → 판정 · D-379 검토해 볼 만함 → 가능성 높음(신고서로 빠진 공제가 드러난 연구소 · 고용처럼)
  return after.filter((a) => {
    const prev = was.get(a.key)?.tone ?? 'need'
    return (a.tone !== 'need' && prev === 'need') || (a.tone === 'good' && prev !== 'good')
  })
}

/** 업체 상세 맨 위 — 먼저 제안할 것 많아야 n개(판정은 이미 좋은 것 먼저 · 같으면 모듈 순서) */
export function topPicks(insights: readonly Insight[], n = 3): Insight[] {
  return insights.filter(isOffer).slice(0, n)
}

/**
 * D-447 '받으면 더 추천' 이름 가운데 — 이미 서류에서 읽어 확인만 기다리는 것(스캔본 · 다른 값). 받으라고 하지 않고 '확인만 하면' 으로.
 * 이름 → 사실 열쇠(맞춤 추천 missing 의 말).
 */
const WAITING_KEYS: [RegExp, string[]][] = [
  [/^업종/, ['businessCategory', 'businessItem']],
  [/^설립일/, ['establishedAt']],
  [/^대표\s*생년월일/, ['representativeBirth']],
  [/주소/, ['businessAddress']],
  [/^직원\s*수/, ['employeeCount']],
  [/^매출/, ['revenue']],
]
export function waitingNames(names: readonly string[], pendingKeys: ReadonlySet<string>): string[] {
  return names.filter((n) => WAITING_KEYS.some(([re, keys]) => re.test(n) && keys.some((k) => pendingKeys.has(k))))
}

/** D-449 화면에 보일 때는 같은 사실을 한 번만('설립일' · '설립일(창업일)' → '설립일') */
export function waitingLabels(names: readonly string[]): string[] {
  const seen = new Set<number>()
  const out: string[] = []
  for (const n of names) {
    const i = WAITING_KEYS.findIndex(([re]) => re.test(n))
    if (i >= 0 && seen.has(i)) continue
    if (i >= 0) seen.add(i)
    out.push(n.replace(/\s*\([^)]*\)$/, ''))
  }
  return out
}

/** 아직 판정 못 한 모듈에 필요한 서류 · 정보 — 겹치지 않게, 많아야 n개 */
export function missingForPicks(insights: readonly Insight[], n = 3): string[] {
  return [...new Set(insights.filter(needsDocs).flatMap((i) => i.missing))].slice(0, n)
}

export interface RecoChip {
  key: string
  label: string
  tone: 'good' | 'maybe'
  /** D-999 곧 넘는 문턱(카드의 soon 그대로) — 오늘 '먼저 제안할 것' 의 왜 지금 */
  soon?: { on: string; why: string }
  /** 지금 연락할 까닭(카드의 now 그대로) */
  now?: string
}

/**
 * 고객 관리 카드의 추천 띠 — 업체마다 모듈 판정을 돌리되 지원사업은 목록이 한 번에 센 '맞는 공고 수' 를 쓴다
 * (업체마다 공고 1,000건을 다시 대 보지 않는다).
 */
export function cardRecoChips(record: ClientOpsRecord, today: string, grantFit: number, usable: (key: string) => boolean = () => true): RecoChip[] {
  const ins = buildInsights(record, today, [], (k) => k !== 'grants' && usable(k), true).filter(isOffer)
  // D-384 신고서에 빠진 공제가 드러난 카드(경정청구 세무사와 검토)는 띠에도 '· 경정청구' — 고객 관리에서 돌려받을 세금이 있는 업체가 바로 보이게
  const refund = (i: Insight) => /경정청구 세무사와 검토/.test(i.action ?? '')
  const chips: RecoChip[] = ins.map((i) => ({ key: i.key, label: refund(i) ? `${i.label} · 경정청구` : i.label, tone: i.tone as RecoChip['tone'], ...(i.soon ? { soon: { on: i.soon.on, why: i.soon.why } } : {}), ...(i.now ? { now: i.now } : {}) }))
  return withGrantChip(chips, grantFit, usable)
}

/**
 * 띠에 '지원사업 n건' 을 얹고 가능성 순으로 — cardRecoChips 의 마지막 단계.
 * D-479 고객 관리는 모듈 판정(무거움)을 업체마다 기억해 두고, 공고 수가 늦게 들어와도 이것만 다시 한다.
 */
export function withGrantChip(chips: readonly RecoChip[], grantFit: number, usable: (key: string) => boolean = () => true): RecoChip[] {
  const out = chips.filter((c) => c.key !== 'grants')
  if (grantFit > 0 && usable('grants')) out.unshift({ key: 'grants', label: `지원사업 ${grantFit}건`, tone: 'good' })
  return out.map((c, i) => ({ c, i })).sort((a, b) => TONE_RANK[a.c.tone] - TONE_RANK[b.c.tone] || a.i - b.i).map((v) => v.c)
}

/** 추천 많은 순 — 가능성 높음 2점 · 검토해 볼 만함 1점 */
export function recoScore(chips: readonly Pick<RecoChip, 'tone'>[]): number {
  return chips.reduce((s, c) => s + (c.tone === 'good' ? 2 : 1), 0)
}

export interface NextStep {
  id: string
  text: string
  why: string
  href: string | null
}

/** 맞춤 추천 — 다음 행동(최대 5) · 확인할 정보 → 가능성 높은 모듈 → 빠진 서류 */
export function recommendNextSteps(
  insights: readonly Insight[],
  pendingCount: number,
  /** D-149: 서류함 손볼 것(만료 · 무슨 서류인지 확인 · 겹친 서류 묶음) — 있으면 서류 탭으로 */
  shelf?: { expired: number; other: number; dup: number },
  /** D-151: 신청 준비 중인 지원사업 — 마감이 가까운 것부터, 서류가 모자라면 맨 위 */
  applying?: readonly { name: string; daysLeft: number | null; missing: number }[],
  /** D-152: 선정됐는데 성공보수를 수금에 안 건 사업 */
  feeToSet?: readonly string[],
): NextStep[] {
  const out: NextStep[] = []
  for (const name of (feeToSet ?? []).slice(0, 2)) out.push({ id: `fee:${name}`, text: `${name} 선정 — 성공보수 수금에 걸기`, why: '걸어 두면 협약 · 입금 뒤 받을 돈으로 수금 · 매출에 잡혀요', href: '?tab=funding' })
  for (const a of [...(applying ?? [])].filter((x) => x.missing > 0 && (x.daysLeft === null || x.daysLeft >= 0)).sort((x, y) => (x.daysLeft ?? 999) - (y.daysLeft ?? 999)).slice(0, 2)) {
    const when = a.daysLeft === null ? '' : a.daysLeft === 0 ? ' · 오늘 마감' : ` · ${a.daysLeft}일 남음`
    out.push({ id: `apply:${a.name}`, text: `${a.name} — 서류 ${a.missing}가지 받기${when}`, why: '모자란 서류만 카톡 문구로 보낼 수 있어요', href: '?tab=funding' })
  }
  if (pendingCount > 0) out.push({ id: 'facts', text: `서류에서 읽은 정보 ${pendingCount}건 확인하기`, why: '확실하지 않은 것만 남겨 두었어요 — 맞으면 한 번에 넣어요', href: '#fact-inbox' })
  if (shelf && shelf.expired + shelf.other + shelf.dup > 0) {
    const parts = [shelf.expired ? `만료 ${shelf.expired}` : '', shelf.other ? `무슨 서류인지 확인 ${shelf.other}` : '', shelf.dup ? `겹친 서류 ${shelf.dup}묶음` : ''].filter(Boolean)
    out.push({ id: 'shelf', text: `서류함 정리하기 — ${parts.join(' · ')}`, why: shelf.expired ? '만료된 서류는 신청 때 막혀요 — 새 발급본을 받아 두세요' : '열어 보고 맞는 칸으로 옮기거나 겹친 것을 지워요', href: '?tab=docs' })
  }
  for (const ins of insights) if ((ins.tone === 'good' || ins.tone === 'maybe') && ins.action) out.push({ id: `ins:${ins.key}`, text: ins.action, why: `${ins.label} — ${ins.detail || ins.headline}`, href: ins.openPath })
  const docs = [...new Set(insights.filter(needsDocs).flatMap((i) => i.missing))]
  if (docs.length) out.push({ id: 'docs', text: `${docs.slice(0, 3).join(' · ')} 받기`, why: '받으면 판정이 바로 나와요(서류 올리기 한 번으로)', href: null })
  return out.slice(0, 5)
}
