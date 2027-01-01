/**
 * 중앙 성장관리 추천 엔진 — 업체 기록(operations_clients) → 성장 후보.
 *
 * 판정을 새로 만들지 않는다(D-618): 맞춤 추천 카드(clientInsights)의 판정 · 지원사업 매칭(grantMatch · grantProfile) ·
 * 인증 보유 · 갱신(certification) · 경정청구 해(reliefYears · refundDeadline) · 부가세 추이(vatYearOverYear) · 매출 증가(revenueGrowthEvent)를 그대로 받아 쓴다.
 * 이 파일이 더하는 것은 '언제' (시기 · 기한)와 '어느 서비스 · 어느 열쇠' 뿐이다.
 *
 *  - 모르는 것은 짐작하지 않는다 — 자격을 '없음' 으로 두지 않고 eligibility 'unknown' + 받을 자료(asks).
 *  - 공식 자격(eligibility)과 담당자 승인은 다르다 — 엔진은 'confirmed' 를 확인된 자료(서류 · 사람이 확인)로만 낸다.
 *  - 어려운 판단(정책금융 기관 · 세무 · 재무 구조)은 hard = true → 담당자 승인함(고객 화면 0).
 *  - 고객에게 갈 글(title · reason)은 중립 안내만 — 금액 · 기관별 전략 · 승인 가능성 0. 근거는 internalNote(내부)에.
 *  - 같은 업체 · 같은 서비스 · 같은 열쇠(scopeKey)면 매일 다시 돌려도 같은 후보 — DB 가 새 줄 · 새 알림을 만들지 않는다.
 * 규칙 계산이다(AI · LLM 호출 0). 저장하지 않는다 — 센터가 미리보기 뒤 growth_item_put 으로 넣는다.
 */
import type { ClientOpsRecord } from '../../types/clientOps'
import type { Insight } from '../clientInsights'
import { reliefYears } from '../clientInsights'
import { matchesFor, type GrantMatch, type GrantNotice } from '../grants/grantMatch'
import { profileOfRecord } from '../grants/grantProfile'
import { clientFacts, ventureConfirmedAt, ventureValidOn, type ClientFacts } from '../../tools/shared/clientPrefill'
import { heldCertifications } from '../../certification/integration/clientContext'
import { renewalPlan } from '../../certification/core/renewal'
import { ventureWorkDoneOf, ventureWorkPendingOn } from '../../certification/core/ventureWork'
import { localDateOf } from '../../lib/appClock'
import type { CertificationKey } from '../../certification/core/types'
import { refundDeadline } from '../yearDates'
import { customFactValue } from '../customerFacts'
import { vatYearOverYear } from '../vatReturnDoc'
import { revenueGrowthEvent, type RevenuePeriod } from './companySize'
import { addDays } from './itemState'

export type CandidateKind =
  | 'grant'
  | 'venture_cert'
  | 'startup_venture_tax'
  | 'startup_tax'
  | 'mainbiz_innobiz'
  | 'cert_renewal'
  | 'rnd_org'
  | 'correction_claim'
  | 'provisional_closing'
  | 'post_closing'
  | 'funding_season'
  | 'revenue_growth'
  | 'turnaround'
  | 'impairment'
  | 'guarantee_repaid'
  | 'loan_maturity'

export const CANDIDATE_KIND_LABEL: Record<CandidateKind, string> = {
  grant: '맞춤 지원사업',
  venture_cert: '벤처확인',
  startup_venture_tax: '창업벤처 감면',
  startup_tax: '창업 감면',
  mainbiz_innobiz: '메인비즈 · 이노비즈 준비',
  cert_renewal: '인증 만료 · 갱신',
  rnd_org: '연구소 · 전담부서',
  correction_claim: '경정청구(과세연도)',
  provisional_closing: '가결산',
  post_closing: '결산 뒤 재무 점검',
  funding_season: '정책자금 시기',
  revenue_growth: '매출 증가 재검토',
  turnaround: '흑자 전환',
  impairment: '자본잠식',
  guarantee_repaid: '보증 상환 뒤 재검토',
  loan_maturity: '대출 · 보증 만기',
}

export type Eligibility = 'confirmed' | 'precheck' | 'unknown' | 'not_yet' | 'not_eligible'
export type Fit = 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN'

export interface GrowthCandidate {
  kind: CandidateKind
  serviceId: string
  scopeKey: string
  /** 고객에게 갈 수 있는 제목 초안(80자) — 담당자가 승인 때 고친다 */
  title: string
  /** 고객에게 갈 수 있는 한 줄 초안(200자) — 중립 안내만 */
  reason: string
  /** 내부 근거(고객 응답 0) */
  internalNote: string
  fit: Fit
  customerFit: 'HIGH' | 'MEDIUM' | 'LOW' | null
  eligibility: Eligibility
  deadline: string | null
  /** 중앙 공고 id(있으면) — 공고 판 · 마감 · 금액을 공고에서 */
  noticeId: string | null
  linkUrl: string | null
  /** 판단에 더 필요한 자료(짐작하지 않고 요청) */
  needs: string[]
  /** 어려운 판단 → 담당자 승인함 */
  hard: boolean
}

/** 후보를 만들 수 없을 만큼 모르는 것 — 자료 요청만 */
export interface InfoAsk {
  kind: CandidateKind
  serviceId: string
  ask: string
  why: string
}

export interface EngineContext {
  /** 오늘(YYYY-MM-DD · 한국 날짜) */
  today: string
  /** 공고(기존 지원사업 모양 — 중앙 공고는 centralNotices 로 바꿔 넣는다) */
  notices: readonly GrantNotice[]
  /** 공고 id → 중앙 공고 uuid(있으면 항목에 공고 판 · 마감을 잇는다) */
  centralIdOf?: (notice: GrantNotice) => string | null
  /** 맞춤 추천 카드 판정(buildInsights) — 같은 판정을 쓰기 위해 받는다(없으면 그 종류는 건너뜀) */
  insights?: readonly Insight[]
}

export interface EngineResult {
  candidates: GrowthCandidate[]
  asks: InfoAsk[]
}

const clip = (s: string, n: number) => (Array.from(s).length > n ? Array.from(s).slice(0, n - 1).join('') + '…' : s)
const monthOf = (d: string) => Number(d.slice(5, 7))
const dayOf = (d: string) => Number(d.slice(8, 10))
const yearOf = (d: string) => Number(d.slice(0, 4))
const addMonths = (day: string, n: number) => {
  const y = yearOf(day)
  const m = monthOf(day) - 1 + n
  const yy = y + Math.floor(m / 12)
  const mm = ((m % 12) + 12) % 12
  const last = new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate()
  return `${yy}-${String(mm + 1).padStart(2, '0')}-${String(Math.min(dayOf(day), last)).padStart(2, '0')}`
}
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)
const DATE = /(20\d{2})[-.년\s]+(\d{1,2})[-.월\s]+(\d{1,2})/
const dateIn = (text: string) => {
  const m = DATE.exec(text || '')
  return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : ''
}

/** 그 사실이 사람 · 서류로 확인된 값인가(입력 · 추정만이면 false) */
export function factConfirmed(record: ClientOpsRecord, key: string): boolean {
  return record.factMeta?.[key]?.status === 'confirmed'
}

/* ------------------------------------------------------------------ */
/* 공고 → 서비스(GOV · RD · LAB · SALES · SITE)                            */
/* ------------------------------------------------------------------ */
const NOTICE_SERVICE: [RegExp, string][] = [
  [/스마트\s*공장|스마트\s*제조/, 'GOV03'],
  [/바우처/, 'GOV04'],
  [/수출|해외\s*진출|해외\s*마케팅/, 'SALES05'],
  [/R\s*&\s*D|연구\s*개발|기술\s*개발/, 'RD06'],
  [/기술\s*사업화|사업화\s*연계/, 'RD07'],
  [/에너지|탄소|친환경\s*설비/, 'SITE05'],
  [/고용\s*유지|장려금/, 'LAB07'],
  [/채용|일자리|인력\s*지원/, 'LAB06'],
  [/\bAX\b|AI|인공지능|디지털|데이터|클라우드|SW|소프트웨어/i, 'GOV02'],
  [/시설|장비|설비/, 'GOV06'],
  [/교육|멘토링|컨설팅|아카데미/, 'GOV07'],
  [/입주|보육|공간/, 'GOV08'],
  [/지역|특화|시[·\s]*군|도\s*특화/, 'GOV05'],
]
export function serviceForNotice(n: Pick<GrantNotice, 'title' | 'summary'>): string {
  const t = `${n.title} ${n.summary ?? ''}`
  for (const [re, id] of NOTICE_SERVICE) if (re.test(t)) return id
  return 'GOV01'
}

function grantCandidates(record: ClientOpsRecord, ctx: EngineContext, out: GrowthCandidate[]) {
  if (!ctx.notices.length) return
  const p = profileOfRecord(record, ctx.today)
  // 같은 판정 함수(matchesFor) — 곧 접수를 시작하는 공고도 미리 준비하게 함께 본다(마감 지난 공고는 늘 빠짐)
  const matches: GrantMatch[] = matchesFor(ctx.notices, p, ctx.today, { includeUpcoming: true })
  for (const m of matches) {
    // 접수 중 + 곧 시작하는 공고(미리 준비) — 마감 지난 공고는 빼고
    if (m.verdict === 'no' || !(m.deadline.open || m.deadline.state === 'upcoming')) continue
    const n = m.notice
    const ok = m.reasons.filter((r) => r.state === 'ok').map((r) => r.label)
    const unknown = m.reasons.filter((r) => r.state === 'unknown')
    const serviceId = serviceForNotice(n)
    const key = n.externalId || n.id
    const fit = m.verdict === 'fit'
    out.push({
      kind: 'grant',
      serviceId,
      scopeKey: `notice:${key}`,
      title: clip(n.title, 80),
      reason: clip(fit ? `${ok.slice(0, 3).join(' · ') || '조건'}이 맞는 공고예요 — 신청 전에 세부 조건을 같이 확인해요` : '조건 몇 가지를 확인하면 신청을 검토할 수 있는 공고예요', 200),
      internalNote: clip(`매칭 ${m.verdict}${m.deadline.open ? '' : ` · ${m.deadline.label}`} · 맞음 ${ok.join(', ') || '-'} · 확인 ${unknown.map((r) => `${r.label}(${r.text})`).join(', ') || '-'}`, 1000),
      fit: fit ? 'HIGH' : 'MEDIUM',
      customerFit: fit ? 'HIGH' : 'MEDIUM',
      // 공고 글에서 읽은 조건은 공식 자격 확정이 아니다 — 맞아도 'precheck'(사람이 확인하면 confirmed)
      eligibility: fit ? 'precheck' : 'unknown',
      deadline: n.applyEnd || null,
      noticeId: ctx.centralIdOf?.(n) ?? null,
      linkUrl: n.url || null,
      needs: unknown.map((r) => r.text),
      hard: false,
    })
  }
}

/* ------------------------------------------------------------------ */
/* 인증 · 업력 시기                                                    */
/* ------------------------------------------------------------------ */
function certCandidates(record: ClientOpsRecord, facts: ClientFacts, ctx: EngineContext, out: GrowthCandidate[], asks: InfoAsk[]) {
  const today = ctx.today
  const est = facts.establishedAt
  const estOk = !!est && factConfirmed(record, 'establishedAt')
  const held = heldCertifications(record)
  const has = (k: CertificationKey) => held.some((h) => h.key === k)
  const ventureNow = ventureValidOn(record, today)
  const ventureAt = ventureConfirmedAt(record)

  // D-996 업무 탭에서 벤처인증을 끝냈는데 그 확인서가 아직이면 — 다시 권하지 않고 확인서부터(기업인증 판정 · 말로 묻는 답과 같은 규칙)
  const ventureWork = ventureWorkPendingOn(ventureWorkDoneOf(record.services?.venture, today, localDateOf), today, held.find((h) => h.key === 'venture') ?? null)
  if (ventureWork.on && !ventureNow) asks.push({ kind: 'venture_cert', serviceId: 'CERT01', ask: '벤처기업확인서(업무 탭 벤처인증 완료 뒤 아직 없음)', why: '받은 확인서가 들어와야 벤처 보유로 보고 다음 혜택을 계산할 수 있어요' })
  // 벤처확인 — 미보유면 창업 초기부터 안내 · 2년차 강화 · 2년 6개월~2년 8개월 기한 위험(3년 전 확인일 · 리드타임 1.5~2개월은 계획 버퍼)
  else if (!ventureNow && !has('venture')) {
    if (!est) asks.push({ kind: 'venture_cert', serviceId: 'CERT01', ask: '설립일(사업자등록증 · 법인등기부)', why: '창업 3년 안 벤처확인 기한을 계산하려면' })
    else {
      const months = facts.months ?? 0
      const three = addMonths(est, 36)
      const risk = months >= 30 && months < 36
      out.push({
        kind: 'venture_cert',
        serviceId: 'CERT01',
        scopeKey: 'cert:venture:none',
        title: '벤처기업 확인을 검토해 보세요',
        reason: months < 36 ? '창업 3년 안에 확인받으면 세액감면 같은 혜택을 함께 검토할 수 있어요' : '벤처확인이 있으면 지원사업 · 금융 심사에 도움이 될 수 있어요',
        internalNote: `미보유 · 업력 ${months}개월${months < 36 ? ` · 3년 도달 ${three}${risk ? ' · 기한 위험(2년 6개월 지남 — 확인 리드타임 1.5~2개월은 보장 아님)' : ''}` : ''} · 유형별 공식 요건 확인 필요`,
        fit: risk ? 'HIGH' : months < 36 ? 'MEDIUM' : 'LOW',
        customerFit: months < 36 ? (risk ? 'HIGH' : 'MEDIUM') : 'LOW',
        eligibility: 'precheck',
        deadline: months < 36 ? addDays(three, -60) : null,
        noticeId: null,
        linkUrl: null,
        needs: [],
        hard: false,
      })
    }
  }

  // 창업벤처 감면(조특법 6조2항) — 창업 3년 안 벤처확인 · 2027-12-31 까지 확인 · 추가 요건은 전문가 확인
  if (est && ventureAt && ventureAt <= addMonths(est, 36) && ventureAt <= '2027-12-31') {
    out.push({
      kind: 'startup_venture_tax',
      serviceId: 'TAX03',
      scopeKey: `once`,
      title: '창업벤처 세액감면 적용을 확인해 보세요',
      reason: '창업 3년 안에 벤처확인을 받으셨어요 — 감면 대상인지 세무사와 함께 확인해요',
      internalNote: `설립 ${est} · 벤처 확인일 ${ventureAt}(3년 안 · 2027-12-31 전) — 기산 · 제1항 제외 · 업종 · 취소/만료 · 법인전환 확인`,
      fit: 'HIGH',
      customerFit: 'MEDIUM',
      eligibility: 'precheck',
      deadline: null,
      noticeId: null,
      linkUrl: null,
      needs: [],
      hard: true,
    })
  }

  // 메인비즈 · 이노비즈 — 업력 3년이 공식 기본 조건 · 90일 전 준비
  if (est) {
    const three = addMonths(est, 36)
    const left = daysBetween(today, three)
    for (const [k, sid, label] of [['mainbiz', 'CERT02', '메인비즈'], ['innobiz', 'CERT03', '이노비즈']] as const) {
      if (has(k)) continue
      if (left > 0 && left <= 90) {
        out.push({
          kind: 'mainbiz_innobiz',
          serviceId: sid,
          scopeKey: `cert:${k}:none`,
          title: `${label} 준비를 시작해 보세요`,
          reason: `업력 3년(${three})이 다가와요 — 그 전에 준비하면 바로 신청을 검토할 수 있어요`,
          internalNote: `업력 3년 도달 ${three}(${left}일 남음) · 업종 · 제외 조건${k === 'innobiz' ? ' · 기술 혁신 근거' : ' · 경영혁신 실적'} 확인 · 강제 취득 아님`,
          fit: 'MEDIUM',
          customerFit: 'MEDIUM',
          eligibility: estOk ? 'confirmed' : 'precheck',
          deadline: three,
          noticeId: null,
          linkUrl: null,
          needs: estOk ? [] : ['설립일 확인(사업자등록증)'],
          hard: false,
        })
      } else if (left > 90) {
        // 아직 이르다 — 만들지 않는다(not_yet 은 저장하지 않고 넘김)
      }
    }
  }

  // 인증 만료 · 갱신 — 유효기간이 적힌 인증만(서류에서 읽은 값)
  const SERVICE_OF: Partial<Record<CertificationKey, string>> = { venture: 'CERT01', mainbiz: 'CERT02', innobiz: 'CERT03', iso9001: 'CERT04', iso14001: 'CERT05' }
  const LABEL_OF: Partial<Record<CertificationKey, string>> = { venture: '벤처확인', mainbiz: '메인비즈', innobiz: '이노비즈', iso9001: 'ISO9001', iso14001: 'ISO14001' }
  for (const h of held) {
    const sid = SERVICE_OF[h.key]
    if (!sid) continue
    if (!h.validUntil) {
      asks.push({ kind: 'cert_renewal', serviceId: sid, ask: `${LABEL_OF[h.key]} 확인서(유효기간)`, why: '만료 · 갱신 일정을 걸려면' })
      continue
    }
    const plan = renewalPlan(h.key, h.validUntil, today)
    if (!plan || plan.phase === 'ok' || plan.phase === 'expired') continue
    out.push({
      kind: 'cert_renewal',
      serviceId: sid,
      scopeKey: `cert:${h.key}:${h.validUntil}`,
      title: `${LABEL_OF[h.key]} 유효기간이 다가와요`,
      reason: `${h.validUntil}까지예요 — 갱신 준비를 미리 시작해요`,
      internalNote: `${plan.phase} · ${plan.daysLeft}일 남음 · 준비 ${plan.todoOn}${plan.graceUntil ? ` · 연장 ${plan.graceUntil}` : ''} · ${plan.why}`,
      fit: plan.phase === 'todo' || plan.phase === 'grace' ? 'HIGH' : 'MEDIUM',
      customerFit: plan.phase === 'todo' || plan.phase === 'grace' ? 'HIGH' : 'MEDIUM',
      eligibility: 'confirmed',
      deadline: plan.phase === 'grace' ? plan.graceUntil : h.validUntil,
      noticeId: null,
      linkUrl: null,
      needs: [],
      hard: false,
    })
  }
}

/* ------------------------------------------------------------------ */
/* 맞춤 추천 카드 판정 재사용(창업 감면 · 연구소 · 정책자금)                    */
/* ------------------------------------------------------------------ */
function insightCandidates(ctx: EngineContext, out: GrowthCandidate[], asks: InfoAsk[]) {
  for (const ins of ctx.insights ?? []) {
    const good = ins.tone === 'good' || ins.tone === 'maybe'
    if (ins.key === 'startup-tax' && good) {
      out.push({
        kind: 'startup_tax', serviceId: 'TAX02', scopeKey: `tax:startup:${yearOf(ctx.today)}`,
        title: '창업중소기업 세액감면을 확인해 보세요', reason: '업력 · 업종 · 지역으로 보면 감면 대상일 수 있어요 — 세무사와 함께 확인해요',
        internalNote: clip(`맞춤 추천 판정(창업 감면): ${ins.headline} — ${ins.detail}`, 1000), fit: ins.tone === 'good' ? 'HIGH' : 'MEDIUM', customerFit: 'MEDIUM',
        eligibility: 'precheck', deadline: null, noticeId: null, linkUrl: null, needs: ins.missing, hard: true,
      })
    }
    if (ins.key === 'labcare' && good) {
      out.push({
        kind: 'rnd_org', serviceId: 'RD01', scopeKey: 'once',
        title: '기업부설연구소 · 전담부서를 검토해 보세요', reason: '실제 연구개발을 하고 계시다면 연구조직 인정을 검토할 수 있어요',
        internalNote: clip(`맞춤 추천 판정(연구소): ${ins.headline} — ${ins.detail} · 인정 ≠ 세액공제 자동 적용`, 1000), fit: ins.tone === 'good' ? 'HIGH' : 'MEDIUM', customerFit: 'MEDIUM',
        eligibility: 'precheck', deadline: null, noticeId: null, linkUrl: null, needs: ins.missing, hard: false,
      })
    }
    if ((ins.key === 'startup-tax' || ins.key === 'labcare' || ins.key === 'policy-funding') && ins.tone === 'need' && ins.missing.length) {
      const sid = ins.key === 'startup-tax' ? 'TAX02' : ins.key === 'labcare' ? 'RD01' : 'FIN05'
      for (const m of ins.missing.slice(0, 3)) asks.push({ kind: ins.key === 'labcare' ? 'rnd_org' : ins.key === 'startup-tax' ? 'startup_tax' : 'funding_season', serviceId: sid, ask: m, why: `${ins.label} 판정에 필요` })
    }
  }
}

/** 결산월 — 회사 정보 '결산월' 칸 또는 크레탑 결과의 결산월만(모르면 null · 12월로 짐작하지 않는다) */
export function settleMonthOf(record: ClientOpsRecord): number | null {
  const v = Number(customFactValue(record, '결산월').replace(/[^0-9]/g, ''))
  if (v >= 1 && v <= 12) return v
  const m = /"settleMonth"\s*:\s*"?(\d{1,2})/.exec(JSON.stringify(record.toolResults ?? []))
  const n = m ? Number(m[1]) : NaN
  return n >= 1 && n <= 12 ? n : null
}

/* ------------------------------------------------------------------ */
/* 세무 · 결산 시기                                                    */
/* ------------------------------------------------------------------ */
function taxCandidates(record: ClientOpsRecord, facts: ClientFacts, ctx: EngineContext, out: GrowthCandidate[], asks: InfoAsk[]) {
  const today = ctx.today
  const type = facts.businessType
  // 경정청구 — 실제 신고 이력(올린 신고서의 '받은 공제 · 감면 YYYY년')이 있는 과세연도만 · 법정신고기한 후 5년 안
  const years = reliefYears(record, facts, today)
  if (!years.length) {
    if (type) asks.push({ kind: 'correction_claim', serviceId: 'TAX01', ask: type === 'individual' ? '최근 5년 종합소득세 신고서' : '최근 5년 법인세 신고서', why: '실제 신고 이력이 있는 과세연도부터 경정청구를 검토하려면(신고 여부를 짐작하지 않음)' })
  }
  for (const y of years) {
    const due = refundDeadline(y.year, type)
    out.push({
      kind: 'correction_claim',
      serviceId: 'TAX01',
      scopeKey: `tax:${type === 'individual' ? 'income' : 'corp'}:${y.year}`,
      title: `${y.year}년 신고분 — 놓친 공제 · 감면이 있는지 확인해 보세요`,
      reason: '이미 낸 세금에서 놓친 혜택이 있는지 세무사와 함께 확인해요',
      internalNote: `신고서 기록 ${y.year}년 · 받은 것: ${[...y.groups].join(', ') || '없음'} · 청구 기한 ${due} — 환급 예상액 · 확정 표현 금지`,
      fit: 'MEDIUM',
      customerFit: 'MEDIUM',
      eligibility: 'precheck',
      deadline: due,
      noticeId: null,
      linkUrl: null,
      needs: [],
      hard: true,
    })
  }

  // 가결산 — 9월 중순 ~ 12월 중순(10월 집중) · 12월 결산으로 확인된 법인만(결산월을 짐작하지 않음)
  const settle = settleMonthOf(record)
  const md = `${String(monthOf(today)).padStart(2, '0')}-${String(dayOf(today)).padStart(2, '0')}`
  if (type === 'corporation') {
    if (settle == null) {
      if (md >= '09-01' && md <= '12-15') asks.push({ kind: 'provisional_closing', serviceId: 'FIS01', ask: '결산월(법인 정관 · 결산서)', why: '가결산 시기를 결산월에 맞춰 계산하려면' })
    } else if (settle === 12 && md >= '09-15' && md <= '12-15') {
      out.push({
        kind: 'provisional_closing',
        serviceId: 'FIS01',
        scopeKey: `year:${yearOf(today)}`,
        title: '올해 가결산을 같이 점검해요',
        reason: '연말 전에 올해 실적을 미리 보면 세금 · 자금 계획을 미리 세울 수 있어요',
        internalNote: `12월 결산 · ${md >= '10-01' && md <= '10-31' ? '10월 집중' : md < '10-01' ? '사전 안내' : '미완료 반복(14일)'} · 기장 준비 2~3주(보장 아님) · 법정 의무 아님`,
        fit: md >= '10-01' && md <= '10-31' ? 'HIGH' : 'MEDIUM',
        customerFit: 'MEDIUM',
        eligibility: 'confirmed',
        deadline: `${yearOf(today)}-12-15`,
        noticeId: null,
        linkUrl: null,
        needs: [],
        hard: false,
      })
    }
    // 결산 뒤 재무 점검 — 12월 결산 법인 · 1~3월(법인세 신고 3월)
    if (settle === 12 && monthOf(today) <= 3) {
      const fy = yearOf(today) - 1
      out.push({
        kind: 'post_closing',
        serviceId: 'FIS02',
        scopeKey: `year:${fy}`,
        title: `${fy}년 결산 · 신고 일정을 챙겨요`,
        reason: '결산을 마친 뒤 재무제표로 자금 · 인증 · 세금 계획을 함께 다시 봐요',
        internalNote: `12월 결산 ${fy} · 법인세 신고 ${yearOf(today)}-03-31(법정 일정은 국세청 자료로) · 확정 결산 뒤 재무 재검토`,
        fit: 'MEDIUM',
        customerFit: 'MEDIUM',
        eligibility: 'confirmed',
        deadline: `${yearOf(today)}-03-31`,
        noticeId: null,
        linkUrl: null,
        needs: [],
        hard: false,
      })
    }
  }
}

/* ------------------------------------------------------------------ */
/* 정책금융 시기 · 재무 이벤트(I32 · I33)                                 */
/* ------------------------------------------------------------------ */
function fundingCandidatesFor(record: ClientOpsRecord, facts: ClientFacts, ctx: EngineContext, out: GrowthCandidate[], asks: InfoAsk[]) {
  const today = ctx.today
  const y = yearOf(today)
  const m = monthOf(today)
  const season = m <= 10 ? 'focus' : 'prepare_next'
  // 정책자금 시기 — 1~10월 검토 집중 · 11~12월 다음 해 준비(실제 열린 공고는 따로 지원사업 후보로)
  out.push({
    kind: 'funding_season',
    serviceId: 'FIN05',
    scopeKey: season === 'focus' ? `year:${y}` : `year:${y + 1}:prepare`,
    title: season === 'focus' ? '올해 정책자금 검토 시기예요' : '내년 정책자금을 미리 준비해요',
    reason: season === 'focus' ? '필요한 자금과 감당할 수 있는 상환 규모부터 함께 확인해요' : '연말에는 결산 · 재무를 정리하고 내년 공고에 맞춰 준비해요',
    internalNote: season === 'focus' ? '1~10월 검토 집중(10월도 잔여 예산 부족 가능 · 지역 예산은 확인 전 모름)' : '11~12월 신규 조달 어려움 · 다음 해 자금 계획 · 전년 조건을 지금 접수 가능으로 표시 금지',
    fit: season === 'focus' ? 'MEDIUM' : 'LOW',
    customerFit: 'MEDIUM',
    eligibility: 'unknown',
    deadline: season === 'focus' ? `${y}-10-31` : null,
    noticeId: null,
    linkUrl: null,
    needs: ['자금 필요 · 목적', '기존 보증 · 대출 잔액과 만기'],
    hard: true,
  })

  // 매출 증가 — 전년 동기간(부가세 같은 기간) 우선 · 없으면 결산 매출 추이 · 가결산과 확정 섞지 않음
  const vat = vatYearOverYear(customFactValue(record, '부가세 신고 추이'))
  let growth: ReturnType<typeof revenueGrowthEvent> | null = null
  let basis = ''
  if (vat) {
    const prev: RevenuePeriod = { amount: vat.prev.base, from: vat.prev.from, to: vat.prev.to, final: true }
    const curr: RevenuePeriod = { amount: vat.cur.base, from: vat.cur.from, to: vat.cur.to, final: true }
    growth = revenueGrowthEvent(prev, curr)
    basis = `부가세 ${vat.cur.from}~${vat.cur.to}`
  } else {
    const t = customFactValue(record, '매출 추이')
    const mm = /(20\d{2})년[^(]*\([^)]*?(20\d{2})년보다\s*([+-]?\d+(?:\.\d+)?)%/.exec(t)
    if (mm && Number(mm[1]) === Number(mm[2]) + 1) {
      // 결산서의 당기 · 전기 숫자로 이미 계산된 비율(전기 금액을 지어내지 않고 비율만 같은 기준으로 본다)
      const r = Number(mm[3]) / 100
      growth = revenueGrowthEvent({ amount: 1000, from: `${mm[2]}-01`, to: `${mm[2]}-12`, final: true }, { amount: 1000 * (1 + r), from: `${mm[1]}-01`, to: `${mm[1]}-12`, final: true })
      basis = `결산 ${mm[1]}년`
    }
  }
  if (growth && (growth.event === 'candidate10' || growth.event === 'priority20')) {
    out.push({
      kind: 'revenue_growth',
      serviceId: 'FIN01',
      scopeKey: `event:revenue:${basis.replace(/\s+/g, '')}`,
      title: '매출이 늘어 자금 조건을 다시 볼 때예요',
      reason: '늘어난 매출로 보증 · 정책자금 조건을 다시 확인해 볼 수 있어요',
      internalNote: `${basis} · ${growth.reason} · ${growth.event === 'priority20' ? '20% 이상 — 우선 내부 검토' : '10% 이상 — 후보'} · 승인 예측 아님`,
      fit: growth.event === 'priority20' ? 'HIGH' : 'MEDIUM',
      customerFit: 'MEDIUM',
      eligibility: 'unknown',
      deadline: null,
      noticeId: null,
      linkUrl: null,
      needs: [],
      hard: true,
    })
  } else if (!growth) {
    asks.push({ kind: 'revenue_growth', serviceId: 'FIN01', ask: '부가세 과세표준증명(올해 · 작년 같은 기간) 또는 2년치 재무제표', why: '전년 같은 기간 매출 증가를 보려면' })
  }

  // 흑자 전환 — 직전 연도 적자 → 결산 연도 흑자(세금 설계 칸의 순이익 두 해)
  const tp = record.taxProfile ?? {}
  const won = (v?: string) => {
    if (!v || !v.trim()) return null
    const n = Number(String(v).replace(/[^0-9-]/g, ''))
    return Number.isFinite(n) ? n : null
  }
  const prevInc = won(tp.vInc1)
  const curInc = won(tp.vInc2)
  if (prevInc != null && curInc != null && prevInc < 0 && curInc > 0) {
    out.push({
      kind: 'turnaround',
      serviceId: 'FIN01',
      scopeKey: `event:turnaround:${y}`,
      title: '흑자로 돌아섰어요 — 자금 조건을 다시 봐요',
      reason: '실적이 좋아진 지금 보증 · 정책자금 조건을 다시 확인해 볼 수 있어요',
      internalNote: `순이익 직전 연도 ${prevInc} → 결산 연도 ${curInc} · 확정 결산인지 확인`,
      fit: 'HIGH', customerFit: 'MEDIUM', eligibility: 'unknown', deadline: null, noticeId: null, linkUrl: null, needs: [], hard: true,
    })
  }

  // 자본잠식 — 지금 잠식이면 내부 위험(고객 공개 0 · 승인함) · 예전 잠식 기록 뒤 해소면 재검토 이벤트
  const assets = facts.totalAssets?.won ?? null
  const debts = facts.totalLiabilities?.won ?? null
  if (assets != null && debts != null) {
    const impaired = assets <= debts
    const wasImpaired = /잠식/.test(customFactValue(record, '자본잠식')) || /"capitalErosion"\s*:\s*true/.test(JSON.stringify(record.toolResults ?? []))
    if (impaired) {
      out.push({
        kind: 'impairment', serviceId: 'FIS04', scopeKey: `event:impairment:${facts.totalAssets?.asOf || y}`,
        title: '재무 구조를 같이 점검해요', reason: '자산과 부채 구성을 함께 보며 재무 구조 개선 방법을 찾아요',
        internalNote: `자산 ${assets} ≤ 부채 ${debts}(${facts.totalAssets?.asOf || '기준 연도 모름'}) — 완전자본잠식 여부 확인 · 높은 위험 · 고객 문구는 담당자가`,
        fit: 'HIGH', customerFit: null, eligibility: 'unknown', deadline: null, noticeId: null, linkUrl: null, needs: [], hard: true,
      })
    } else if (wasImpaired) {
      out.push({
        kind: 'impairment', serviceId: 'FIN01', scopeKey: `event:impairment-resolved:${facts.totalAssets?.asOf || y}`,
        title: '재무 구조가 좋아졌어요 — 자금 조건을 다시 봐요', reason: '개선된 재무로 보증 · 정책자금 조건을 다시 확인해 볼 수 있어요',
        internalNote: `예전 자본잠식 기록 → 지금 자산 ${assets} > 부채 ${debts} — 해소 시점 · 확정 결산 확인`,
        fit: 'HIGH', customerFit: 'MEDIUM', eligibility: 'unknown', deadline: null, noticeId: null, linkUrl: null, needs: [], hard: true,
      })
    }
  }

  // 보증 · 대출 — 업체 기록의 '보증 만기' · '대출 만기' · '보증 상환일' 칸(날짜)만 · 없으면 묻는다
  const maturities: [string, string][] = [['보증 만기', '보증'], ['대출 만기', '대출']]
  let anyDebtInfo = false
  for (const [label, what] of maturities) {
    const v = customFactValue(record, label)
    if (!v) continue
    anyDebtInfo = true
    const d = dateIn(v)
    if (!d) continue
    const left = daysBetween(today, d)
    if (left >= 0 && left <= 90) {
      out.push({
        kind: 'loan_maturity', serviceId: 'FIN08', scopeKey: `event:maturity:${what}:${d}`,
        title: `${what} 만기(${d})가 다가와요`, reason: '만기 전에 연장 · 상환 · 전환 방법을 함께 확인해요',
        internalNote: `${label} ${v} · ${left}일 남음 · 전환 · 병행 조건은 기관 확인 뒤 확정`,
        fit: 'HIGH', customerFit: 'HIGH', eligibility: 'confirmed', deadline: d, noticeId: null, linkUrl: null, needs: [], hard: true,
      })
    }
  }
  const repaid = customFactValue(record, '보증 상환일')
  if (repaid) {
    anyDebtInfo = true
    const d = dateIn(repaid)
    if (d && d <= today && daysBetween(d, today) <= 180) {
      out.push({
        kind: 'guarantee_repaid', serviceId: 'FIN01', scopeKey: `event:repaid:${d}`,
        title: '보증을 상환하셨어요 — 다음 자금 조건을 다시 봐요', reason: '상환 뒤 보증 여력이 생겼을 수 있어요 — 조건을 함께 확인해요',
        internalNote: `보증 상환 ${d} · 순증 · 전환 조건은 기관 확인 뒤`,
        fit: 'MEDIUM', customerFit: 'MEDIUM', eligibility: 'unknown', deadline: null, noticeId: null, linkUrl: null, needs: [], hard: true,
      })
    }
  }
  if (!anyDebtInfo) asks.push({ kind: 'loan_maturity', serviceId: 'FIN08', ask: '기존 보증 · 대출(기관 · 잔액 · 만기)', why: '만기 · 전환 · 상환 뒤 재검토를 챙기려면(있으면 그대로 고지)' })
}

/** 업체 한 곳의 후보 — 같은 입력이면 늘 같은 결과(순수 함수 · 저장 0) */
export function growthCandidates(record: ClientOpsRecord, ctx: EngineContext): EngineResult {
  const out: GrowthCandidate[] = []
  const asks: InfoAsk[] = []
  if (record.archivedAt) return { candidates: out, asks }
  const facts = clientFacts(record, new Date(`${ctx.today}T00:00:00`))
  const steps: ((r: ClientOpsRecord, f: ClientFacts, c: EngineContext, o: GrowthCandidate[], a: InfoAsk[]) => void)[] = [
    (r, _f, c, o) => grantCandidates(r, c, o),
    certCandidates,
    (_r, _f, c, o, a) => insightCandidates(c, o, a),
    taxCandidates,
    fundingCandidatesFor,
  ]
  for (const step of steps) {
    try {
      step(record, facts, ctx, out, asks)
    } catch {
      // 한 종류가 이 업체 값으로 실패해도 나머지 후보는 낸다(맞춤 추천 카드와 같은 원칙)
    }
  }
  // 같은 서비스 · 같은 열쇠는 하나(먼저 나온 것)
  const seen = new Set<string>()
  const candidates = out.filter((c) => {
    const k = `${c.serviceId}|${c.scopeKey}`
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
  const askSeen = new Set<string>()
  return { candidates, asks: asks.filter((a) => (askSeen.has(a.ask) ? false : (askSeen.add(a.ask), true))) }
}

/** 센터 일괄 넣기용 — 후보 → growth_item_put 한 줄(작업공간 · 업체는 호출하는 쪽이) */
export function candidateRow(c: GrowthCandidate, ws: string, clientId: string, ruleVersion = '0.1.0') {
  return {
    workspace_id: ws,
    client_id: clientId,
    service_id: c.serviceId,
    scope_key: c.scopeKey,
    origin: 'auto',
    title: c.title,
    reason: c.reason,
    deadline: c.deadline,
    link_url: c.linkUrl,
    notice_id: c.noticeId,
    internal_note: [c.internalNote, c.needs.length ? `받을 자료: ${c.needs.join(', ')}` : '', c.hard ? '담당자 판단 필요' : ''].filter(Boolean).join(' · ').slice(0, 1000),
    fit: c.fit,
    customer_fit: c.customerFit,
    eligibility: c.eligibility,
    rule_version: ruleVersion,
  }
}
