/**
 * D-784 고객 목록 한 장 · D-785 영업 현황 한 장 — 그 화면이 쓰는 함수 그대로.
 *  - 서류 덜 받음 · 받을 돈 · 받을 날 지남 · 약속 지남 · 회신 대기 = 고객 관리 '보기'(clientOpsFilter)와 같은 조건 · [고객 관리에서 보기] 는 그 보기로 열린다
 *  - 모듈이 되는 업체 = 고객 관리 카드의 추천 띠(cardRecoChips — 지원사업은 공고 목록이 필요해 여기서는 세지 않는다)
 *  - 영업 단계 · 현황 = 영업 보드(groupBySalesStage)
 * 줄에는 회사 이름과 그 화면의 값만(사람 이름 · 전화 없음). 무거운 판정을 부르므로 runner 가 그때 import 한다.
 */
import { offerFeeText } from '../offerSheet'
import { pastDays, pastDaysText, pastFees, pastFeesText } from '../workPast'
import { placeOf } from '../goOut'
import { goKindOf } from '../apptKind'
import { areaLabel, areaOf, nearForDay, nearLevel, nearStops, visitArea, type Area, type NearList } from '../nearby'
import { expertCall, handedList, handedState } from '../handed'
import type { ClientOpsRecord, FundingApplication, HirePlan, SalesStage } from '../../types/clientOps'
import { openPlans, planEnd, planStart, planTitle } from '../hirePlan'
import { SALES_STAGE_LABEL, SALES_STAGE_ORDER, contractStageOf, isGrantApp, isGrantBookmark, serviceStateOf } from '../../types/clientOps'
import { isFundOrg } from '../fundApply'
import { applyRunText, applyStage } from '../grants/grantApply'
import { sayName } from '../sayName'
import { SERVICES, SERVICE_STATUS_LABEL, isServiceTouched } from '../../content/clientOpsCatalog'
import { clientOpsProgress, documentsWithExpiry, missingDocumentsFor } from '../clientOpsAlerts'
import { allDocumentMetas } from '../clientOpsDocuments'
import { BUILTIN_NAME_HINTS } from '../docNameHints'
import { openRequests, requestProgress } from '../docRequests'
import { credentialsOf } from '../grants/grantProfile'
import { CERT_LABEL } from '../grants/grantMatch'
import { SERVICE_KEYS, isServiceStarted } from '../../content/clientOpsCatalog'
import { filterClients, type ClientFilterKey } from '../clientOpsFilter'
import { careList } from '../clientCare'
import { cardRecoChips } from '../clientInsights'
import { kosmeClients } from '../kosmeClients'
import { kosmeInYear, kosmeOpensText } from '../../tools/policyFunding/kosme/judge'
import { semasInYear } from '../../tools/policyFunding/semas/judge'
import { SCHEDULE_KIND_LABEL, buildAllSchedule, type ScheduleKind } from '../clientOpsSchedule'
import { askedWhen, requestSummary } from '../docRequests'
import { feeStateOf, fundingFactsOf, moneyPlanOf } from '../feeStatus'
import { clientFacts } from '../../tools/shared/clientPrefill'
import { formatWon } from '../customerFacts'
import { CONTENT_SOURCES, LINK_SOURCE } from '../marketing/mkPath'
import { SALES_STALE_DAYS } from '../../content/salesCatalog'
import { INSIGHT_TONE_LABEL } from '../insightLabels'
import { daysInStage, groupBySalesStage, isContractClient, isProspect, salesInFlow, salesStageOf, signedInMonth } from '../salesPipeline'
import { journalTouch, recontacts } from '../recontact'
import { lookTitle, salesLook, sourceLine } from '../salesLook'
import { journalReview, reviewPeriod } from '../journalReview'
import type { JournalEntry } from '../../types/bridge'
import { josa, particle } from '../../lib/josa'
import { isKeepDoc, keepDues, keepUnknown, type KeepKind } from '../keepRights'
import { addDaysLocal } from '../clientOpsNextAction'
import type { ListAsk, ListSeg, ListSpan, SegOp } from './listCommand'
import type { CommandResult, CommandRow } from './types'
import { won } from './types'
import { spanEnd, unknownWork, workLook, workSpan } from '../workLook'
import type { Income } from '../finance/financeCore'
import { wonShortText } from '../feeAsk'

/** 한 장에 보이는 줄 수 — 나머지는 '그 밖에 n곳' */
const MAX = 8
/** D-951 마케팅 화면 '글을 보고 온 곳' 과 같은 유입 경로(mkPath CONTENT_SOURCES + LINK_SOURCE) */
const VIA_CONTENT_SOURCES: readonly string[] = [...CONTENT_SOURCES, LINK_SOURCE]
const md = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}` : '')

type Row = { name: string; value: string; rank: number }

function listResult(ask: ListAsk, rows: Row[], what: string, link: { label: string; path: string }, sumText = '', empty = '', noun = '업체'): CommandResult {
  const sorted = [...rows].sort((a, b) => b.rank - a.rank)
  if (!sorted.length) return { kind: 'client-list', ok: true, title: empty || `${what} ${josa(noun, '이/가')} 지금은 없어요`, heard: [ask.heard], rows: [], links: [link], aiText: '' }
  const shown: CommandRow[] = sorted.slice(0, MAX).map((r, i) => ({ label: r.name, value: r.value, strong: i === 0 }))
  const title = `${what} ${noun} ${sorted.length}곳${sumText ? ` · ${sumText}` : ''}`
  return {
    kind: 'client-list',
    ok: true,
    title,
    heard: [ask.heard],
    rows: shown,
    notes: [...(sorted.length > MAX ? [`그 밖에 ${sorted.length - MAX}곳 — [${link.label}] 에서 모두 볼 수 있어요`] : []), '고객 관리 · 영업 보드와 같은 기준이에요(규칙 계산)'],
    links: [link],
    aiText: [`${title}(규칙 계산 · 그대로)`, ...sorted.slice(0, 20).map((r) => `- ${r.name}: ${r.value}`)].join('\n'),
  }
}

/**
 * D-868 순위 한 장 — 있는 숫자를 줄 세우기만 한다(새 계산 0).
 *  계약 금액 · 받은 돈 = 돈 탭(moneyPlanOf) · 회사 매출 · 직원 수 = 모듈이 쓰는 회사 정보(clientFacts) · 계약일 = 계약 칸 · 받을 날 = 수금 항목(feeStateOf 가 '지남' 이라 한 것)
 */
/** D-871 기간 낱말 → 날짜 범위(오늘까지) */
function spanRange(span: ListSpan, today: string): { from: string; to: string } {
  const p2 = (n: number) => String(n).padStart(2, '0')
  const plus = (d: string, n: number) => {
    const t = new Date(`${d}T00:00:00Z`)
    t.setUTCDate(t.getUTCDate() + n)
    return t.toISOString().slice(0, 10)
  }
  const y = Number(today.slice(0, 4))
  const m = Number(today.slice(5, 7))
  const monday = plus(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7))
  if (span === 'week') return { from: monday, to: today }
  if (span === 'lastWeek') return { from: plus(monday, -7), to: plus(monday, -1) }
  if (span === 'month') return { from: `${y}-${p2(m)}-01`, to: today }
  if (span === 'lastMonth') {
    const [ly, lm] = m === 1 ? [y - 1, 12] : [y, m - 1]
    return { from: `${ly}-${p2(lm)}-01`, to: plus(`${y}-${p2(m)}-01`, -1) }
  }
  if (span === 'year') return { from: `${y}-01-01`, to: today }
  if (span === 'lastYear') return { from: `${y - 1}-01-01`, to: `${y - 1}-12-31` }
  return { from: plus(today, -30), to: today }
}

/** 적힌 때(ISO) → 이 기기의 날짜(YYYY-MM-DD) — 날짜만 적힌 값은 그대로 */
function localDay(iso: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso
  const t = new Date(iso)
  if (Number.isNaN(t.getTime())) return ''
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`
}

/** D-871 그 기간에 계약한 · 새로 등록한 업체 — 계약 칸의 계약일 · 업체를 등록한 날로 거르기만 */
function spanResult(ask: ListAsk, live: readonly ClientOpsRecord[], today: string): CommandResult {
  // D-951 유입 경로로 거른 '글 보고 온 곳' 은 기간을 안 말했으면 모든 날(마케팅 화면 '글을 보고 온 곳' 과 같은 경로 값)
  const allDays = !ask.span && !ask.range && !!ask.via
  const { from, to } = allDays ? { from: '0000-01-01', to: '9999-12-31' } : ask.range ?? spanRange(ask.span ?? 'month', today)
  const signed = ask.by === 'signedIn'
  const via = ask.via ?? null
  const rows: Row[] = []
  let fromContent = 0
  for (const r of live) {
    const d = signed ? (isContractClient(r) ? (r.contract.signedAt ?? '').slice(0, 10) : '') : localDay(r.createdAt ?? '')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d < from || d > to) continue
    const source = (r.sales?.source ?? '').trim()
    if (via && !via.includes(source)) continue
    if (!signed && VIA_CONTENT_SOURCES.includes(source)) fromContent += 1
    const kind = isContractClient(r) ? '계약 고객' : '잠재고객'
    rows.push({ name: r.companyName, value: signed ? `계약일 ${md(d)}` : via ? `${md(d)} 등록 · ${source} · ${kind}` : `${md(d)} 등록 · ${kind}`, rank: Date.parse(`${d}T00:00:00Z`) })
  }
  const link = signed ? { label: '영업 보드 열기', path: '/sales/board' } : via ? { label: '영업 관리 › 잠재고객 열기', path: '/sales/board' } : { label: '고객 관리 열기', path: '/ops/clients' }
  const range = allDays ? '' : `${md(from)} ~ ${md(to)}`
  const res = listResult(ask, rows, `${ask.heard} —`, link, '', range ? `${josa(ask.heard, '이/가')} 없어요 (${range})` : `${josa(ask.heard, '이/가')} 없어요`)
  const viaBasis = via ? `영업 관리 '유입 경로' 가 ${via.join(' · ')} 인 곳이에요(마케팅 화면 '글을 보고 온 곳' 과 같은 값)` : ''
  const basis = signed ? `계약 칸의 계약일이 ${range} 인 계약 고객이에요` : via ? (range ? `${viaBasis} · 등록한 날 ${range}` : viaBasis) : `업체를 등록한 날이 ${range} 인 곳이에요(보관한 업체는 뺌)`
  if (!rows.length) return { ...res, notes: [signed ? '계약일은 업체 화면 › 계약 칸에 적은 날로 세요' : via ? '문의가 오면 영업 관리 › 잠재고객에 유입 경로(스레드 · 인스타 …)와 함께 적어 두면 여기서 세요' : '업체를 등록한 날로 세요'] }
  // D-951 그 기간에 새로 등록한 곳 가운데 글 · 영상 · 상담 링크로 온 곳(유입 경로) — '이번 달 문의 몇 건' 에 같이
  const contentNote = !signed && !via && fromContent ? [`그중 글 · 영상 · 상담 링크로 온 곳 ${fromContent}곳(영업 관리 유입 경로)`] : []
  return { ...res, title: `${ask.heard} ${rows.length}곳`, notes: [...contentNote, ...(res.notes ?? []).filter((n) => !n.startsWith('고객 관리 · 영업 보드와')), basis], aiText: [`${ask.heard} ${rows.length}곳(규칙 계산 · 그대로${range ? ` · ${range}` : ''})`, ...res.rows.map((x) => `- ${x.label}: ${x.value}`)].join('\n') }
}

/** 주소 글 → 시 · 도 두 글자('서울특별시 강남구' → '서울' · '충청북도 청주시' → '충북') — 못 읽으면 '' */
function regionOf(address: string): string {
  const a = address.trim()
  const long: Record<string, string> = { 충청북도: '충북', 충청남도: '충남', 전라북도: '전북', 전북특별자치도: '전북', 전라남도: '전남', 경상북도: '경북', 경상남도: '경남', 강원특별자치도: '강원', 제주특별자치도: '제주', 세종특별자치시: '세종' }
  for (const [k, v] of Object.entries(long)) if (a.startsWith(k)) return v
  const m = /^(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)/.exec(a)
  return m ? m[1] : ''
}
const REGION_GROUP: Record<string, string[]> = { 충청: ['충북', '충남', '대전', '세종'], 전라: ['전북', '전남', '광주'], 경상: ['경북', '경남', '대구', '부산', '울산'] }
const cmp = (v: number, op: SegOp, n: number) => (op === 'gte' ? v >= n : op === 'gt' ? v > n : op === 'lte' ? v <= n : v < n)

/** D-873 조건으로 업체 찾기 — 회사 정보(주소 · 업종 · 법인/개인 · 직원 수 · 매출)와 빈 칸으로 거르기만 */
function segResult(ask: ListAsk, live: readonly ClientOpsRecord[], today: string): CommandResult {
  const seg: ListSeg = ask.seg ?? {}
  const now = new Date(`${today}T00:00:00`)
  const link = { label: '고객 관리 열기', path: '/ops/clients' }
  const rows: Row[] = []
  // 그 칸이 비어 조건을 볼 수 없는 업체 수
  let unknown = 0
  const sorted = [...live].sort((a, b) => a.companyName.localeCompare(b.companyName, 'ko'))
  for (const r of sorted) {
    const f = clientFacts(r, now)
    const kind = isContractClient(r) ? '계약 고객' : '잠재고객'
    if (seg.missing) {
      const v =
        seg.missing === 'phone' ? r.contactPhone : seg.missing === 'email' ? r.contactEmail : seg.missing === 'biz' ? r.businessNumber : seg.missing === 'address' ? r.businessAddress || f.address
        : seg.missing === 'next' ? r.nextAction : seg.missing === 'signed' ? (isContractClient(r) ? r.contract.signedAt || '' : '-') : seg.missing === 'person' ? r.representativeName || r.contactName
        : seg.missing === 'industry' ? r.industry || f.industryText : f.employeeCount === null ? '' : String(f.employeeCount)
      if (!String(v ?? '').trim()) rows.push({ name: r.companyName, value: kind, rank: 0 })
      continue
    }
    if (seg.birthday) {
      // D-874 대표 생일 — 생년월일 칸의 달 · 날만 본다(나이 · 해는 쓰지 않는다 · 사람 이름은 줄에 넣지 않는다)
      const b = r.representativeBirth || f.representativeBirth || ''
      if (!/^\d{4}-\d{2}-\d{2}$/.test(b)) {
        unknown += 1
        continue
      }
      const md0 = b.slice(5)
      const m = Number(today.slice(5, 7))
      let hit = false
      if (seg.birthday === 'today' || seg.birthday === 'tomorrow') {
        const d = new Date(`${today}T00:00:00Z`)
        d.setUTCDate(d.getUTCDate() + (seg.birthday === 'tomorrow' ? 1 : 0))
        hit = d.toISOString().slice(5, 10) === md0
      } else if (seg.birthday === 'week') {
        const t0 = new Date(`${today}T00:00:00Z`)
        const mon = new Date(t0)
        mon.setUTCDate(t0.getUTCDate() - ((t0.getUTCDay() + 6) % 7))
        for (let i = 0; i < 7; i += 1) {
          const d = new Date(mon)
          d.setUTCDate(mon.getUTCDate() + i)
          if (d.toISOString().slice(5, 10) === md0) hit = true
        }
      } else {
        const want = seg.birthday === 'nextMonth' ? (m === 12 ? 1 : m + 1) : m
        hit = Number(b.slice(5, 7)) === want
      }
      if (hit) rows.push({ name: r.companyName, value: `대표 생일 ${Number(b.slice(5, 7))}월 ${Number(b.slice(8, 10))}일 · ${kind}`, rank: -(Number(b.slice(5, 7)) * 100 + Number(b.slice(8, 10))) })
      continue
    }
    const bits: string[] = []
    let ok = true
    let blank = false
    if (seg.region) {
      const reg = regionOf(r.businessAddress || f.address || '')
      if (!reg) blank = true
      else if (!(REGION_GROUP[seg.region] ?? [seg.region]).includes(reg)) ok = false
      else bits.push(reg)
    }
    if (seg.industry) {
      const text = `${r.industry ?? ''} ${f.industryText ?? ''}`.trim()
      if (!text) blank = true
      else if (!text.toLowerCase().includes(seg.industry.toLowerCase())) ok = false
      else bits.push((r.industry || f.industryText).trim().slice(0, 14))
    }
    if (seg.biz) {
      if (!f.businessType) blank = true
      else if (f.businessType !== seg.biz) ok = false
      else bits.push(seg.biz === 'corporation' ? '법인' : '개인사업자')
    }
    if (seg.staff) {
      if (f.employeeCount === null) blank = true
      else if (!cmp(f.employeeCount, seg.staff.op, seg.staff.n)) ok = false
      else bits.push(`직원 ${f.employeeCount}명`)
    }
    if (seg.years) {
      if (f.years === null) blank = true
      else if (!cmp(f.years, seg.years.op, seg.years.n)) ok = false
      else bits.push(`업력 ${f.years}년`)
    }
    if (seg.revenue) {
      if (!f.revenue || !(f.revenue.won > 0)) blank = true
      else if (!cmp(f.revenue.won, seg.revenue.op, seg.revenue.won)) ok = false
      else bits.push(`매출 ${formatWon(f.revenue.won)}`)
    }
    if (!ok) continue
    if (blank) {
      unknown += 1
      continue
    }
    rows.push({ name: r.companyName, value: `${bits.join(' · ')} · ${kind}`, rank: seg.staff ? (f.employeeCount ?? 0) : seg.revenue ? (f.revenue?.won ?? 0) : seg.years ? (f.years ?? 0) : 0 })
  }
  const blankNote = unknown > 0 ? [`그 칸이 비어 있어 볼 수 없는 업체 ${unknown}곳은 뺐어요 — 회사 정보를 채우면 같이 나와요`] : []
  const basis = seg.birthday ? '회사 정보의 대표자 생년월일 칸에서 달 · 날만 봤어요(보관한 업체는 뺌)' : seg.missing ? '업체 기록의 그 칸이 비어 있는 곳이에요(보관한 업체는 뺌)' : '회사 정보에 적힌 값으로 걸렀어요(주소 · 업종 · 직원 수 · 매출 — 보관한 업체는 뺌)'
  const res = listResult(ask, rows, `${ask.heard} —`, link, '', seg.missing ? `${ask.heard}가 없어요 — 모두 채워져 있어요` : `${ask.heard}가 없어요`)
  if (!rows.length) return { ...res, notes: [...blankNote, basis] }
  // 생일은 사람의 정보다 — AI 에는 넘기지 않는다(줄에만)
  return { ...res, title: `${ask.heard} ${rows.length}곳`, notes: [...(res.notes ?? []).filter((n) => !n.startsWith('고객 관리 · 영업 보드와')), ...blankNote, basis], ...(seg.birthday ? { aiText: '' } : {}) }
}

/** D-878 업무로 여러 업체 — 업무 탭의 칸(상태 · 목표일 · 다음 할 일) 그대로 · 적어 둔 업무만 */
function workResult(ask: ListAsk, live: readonly ClientOpsRecord[]): CommandResult {
  const w = ask.work ?? { status: 'any' as const }
  const link = { label: '고객 관리 열기', path: '/ops/clients' }
  const want = (st: string) => (w.status === 'any' ? st !== 'not_applicable' : w.status === 'doing' ? st === 'in_progress' || st === 'waiting_client' : w.status === 'done' ? st === 'done' : w.status === 'waiting' ? st === 'waiting_client' : w.status === 'hold' ? st === 'on_hold' : st === 'not_started')
  const named = (m: { label: string; shortLabel: string }) => !w.service || `${m.shortLabel}·${m.label}`.replace(/\s+/g, '').includes(w.service)
  const rows: (Row & { ai: string })[] = []
  const clients = new Set<string>()
  for (const r of [...live].sort((a, b) => a.companyName.localeCompare(b.companyName, 'ko'))) {
    for (const m of SERVICES) {
      const st = r.services?.[m.key]
      if (!st || !named(m) || !isServiceTouched(st) || !want(st.status)) continue
      const due = md(st.dueDate)
      clients.add(r.id)
      rows.push({
        name: r.companyName,
        value: `${m.shortLabel || m.label} ${SERVICE_STATUS_LABEL[st.status]}${due ? ` · 목표 ${due}` : ''}${st.nextStep.trim() ? ` · 다음: ${st.nextStep.trim().slice(0, 24)}` : ''}`,
        // 목표일이 이른 것부터(없는 것은 뒤)
        rank: /^\d{4}-\d{2}-\d{2}$/.test(st.dueDate) ? -Date.parse(`${st.dueDate}T00:00:00Z`) : -8e15,
        ai: `${m.shortLabel || m.label} ${SERVICE_STATUS_LABEL[st.status]}${due ? ` · 목표 ${due}` : ''}`,
      })
    }
  }
  const res = listResult(ask, rows, `${ask.heard} —`, link, '', `${ask.heard}${/[가-힣]$/.test(ask.heard) ? '가' : ''} 없어요 — 업체 화면 › 업무 탭에 적어 둔 것만 세요`)
  if (!rows.length) return res
  const title = `${ask.heard} ${rows.length}건 · 업체 ${clients.size}곳`
  const sorted = [...rows].sort((a, b) => b.rank - a.rank)
  return {
    ...res,
    title,
    notes: [...(res.notes ?? []).filter((n) => !n.startsWith('고객 관리 · 영업 보드와')), '업체 화면 › 업무 탭에 적어 둔 상태 그대로예요(보관한 업체는 뺌)'],
    // 다음 할 일 글에는 사람 이름이 들 수 있다 — AI 에는 업체 · 업무 · 상태만
    aiText: [`${title}(규칙 계산 · 그대로)`, ...sorted.slice(0, 20).map((x) => `- ${x.name}: ${x.ai}`)].join('\n'),
  }
}

/** D-1080 신청 준비 중 · 결과를 기다리는 곳 — 신청 탭의 값 그대로(신청하는 날이 가까운 것부터) */
function applyResult(ask: ListAsk, live: readonly ClientOpsRecord[], today: string): CommandResult {
  const want = ask.apply ?? { at: 'preparing' as const, of: '' as const }
  const mine = (a: FundingApplication) => (want.of === '' ? true : want.of === 'grant' ? isGrantApp(a) : want.of === 'fund' ? !isGrantApp(a) : isFundOrg(a, want.of))
  const rows = live.flatMap((r) =>
    r.fundingApplications
      .filter((a) => !isGrantBookmark(a) && applyStage(a) === want.at && mine(a))
      .map((a) => {
        const on = want.at === 'waiting' ? a.resultDueDate || a.submittedAt : a.applyOpenDate && a.applyOpenDate >= today ? a.applyOpenDate : a.applyDueDate
        return { name: r.companyName, value: `${sayName(a.programName) || '신청'} · ${applyRunText(r, a, today)}`, rank: on ? -Date.parse(`${on.slice(0, 10)}T00:00:00Z`) : -8e15 }
      }),
  )
  const res = listResult(ask, rows, ask.heard.replace(/\s*업체$/, ''), { label: '지원사업 신청 준비 열기', path: '/grants?view=applying' }, '', `${ask.heard}가 없어요 — 업체 화면 › 신청 탭에 적어 둔 것만 세요`)
  return { ...res, links: want.of === 'kosme' || want.of === 'semas' || want.of === 'fund' ? [{ label: '정책자금 공고 · 내 업체 열기', path: `/tools/policy-funding/notice${want.of === 'semas' ? '?of=semas' : ''}` }] : res.links, notes: ['업체 화면 › 신청 탭에 적어 둔 상태 그대로예요(보관한 업체는 뺌)'] }
}

/** D-1107 들은 채용 · 정규직 전환 · 육아휴직 계획 — 이른 때부터(때를 모르는 것은 뒤) */
function hireResult(ask: ListAsk, live: readonly ClientOpsRecord[], today: string): CommandResult {
  const want = ask.hire ?? ''
  const mine = (k: HirePlan['kind']) => (want ? k === want : k !== 'convert' && k !== 'leave')
  const rows = live.flatMap((r) => {
    if (ask.hireLead && isContractClient(r)) return []
    const span = ask.hireIn
    const list = openPlans(r).filter((p) => mine(p.kind) && (!span || (!!p.when && planStart(p) <= span.to && planEnd(p) >= span.from)))
    return list.length ? [{ name: r.companyName, value: list.map((p) => `${planTitle(p, today)}${p.recheck && !p.toldDoneOn ? '(그대로인지 확인)' : p.when && planEnd(p) < today ? '(뽑으셨는지 확인)' : p.appliedOn ? '(참여 신청함)' : ''}`).join(' · ').slice(0, 80), rank: list[0].when ? -Date.parse(`${planStart(list[0])}T00:00:00Z`) : -8e15 }] : []
  })
  const res = listResult(ask, rows, ask.heard.replace(/\s*업체$/, ''), { label: '고객 관리 열기', path: '/ops/clients' }, '', `${ask.heard}가 아직 없어요 — 상담에서 들은 계획은 업체 화면 › 더보기 › 채용 계획에 적어요`)
  return { ...res, notes: [...(res.notes ?? []).filter((n) => !/같은 기준/.test(n)), '상담에서 듣고 적어 둔 계획만 봤어요'] }
}

function rankResult(ask: ListAsk, live: readonly ClientOpsRecord[], today: string): CommandResult {
  if (ask.by === 'signedIn' || ask.by === 'addedIn') return spanResult(ask, live, today)
  const by = ask.by ?? 'contract'
  const link = by === 'overdueAge' ? { label: '고객 관리에서 보기', path: '/ops/clients?filter=overdue' } : { label: '고객 관리 열기', path: '/ops/clients' }
  const rows: Row[] = []
  let what = ''
  let empty = ''
  let basis = ''
  if (by === 'contract' || by === 'received') {
    for (const r of live) {
      const m = moneyPlanOf(r, today)
      const n = by === 'contract' ? m.contract : m.received
      if (n > 0) rows.push({ name: r.companyName, value: by === 'contract' ? `계약 ${won(m.contract)} · 받은 돈 ${won(m.received)}` : `받은 돈 ${won(m.received)} · 계약 ${won(m.contract)}`, rank: n })
    }
    what = by === 'contract' ? '계약 금액이 큰 순서 —' : '받은 돈이 많은 순서 —'
    empty = '계약 금액 · 수금 항목을 적은 업체가 아직 없어요 — 업체 화면 › 돈 탭에 적으면 줄 세워 드려요'
    basis = by === 'contract' ? '돈 탭의 계약 금액 순서예요(그 회사의 매출이 아니라 나와 맺은 계약)' : '돈 탭에서 받았다고 적은 돈 순서예요'
  } else if (by === 'revenue' || by === 'staff') {
    const now = new Date(`${today}T00:00:00`)
    for (const r of live) {
      const f = clientFacts(r, now)
      if (by === 'revenue' && f.revenue && f.revenue.won > 0) rows.push({ name: r.companyName, value: `매출 ${formatWon(f.revenue.won)}${f.revenue.asOf ? ` (${f.revenue.asOf})` : ''}${f.revenue.estimated ? ' · 예상값' : ''}`, rank: f.revenue.won })
      if (by === 'staff' && f.employeeCount !== null && f.employeeCount > 0) rows.push({ name: r.companyName, value: `직원 ${f.employeeCount}명`, rank: f.employeeCount })
    }
    what = by === 'revenue' ? '회사 매출이 큰 순서 —' : '직원이 많은 순서 —'
    empty = by === 'revenue' ? '매출을 아는 업체가 아직 없어요 — 재무제표 · 부가세 과세표준증명을 받으면 채워져요' : '직원 수를 아는 업체가 아직 없어요 — 회사 정보에 적거나 4대보험 명부를 받으면 채워져요'
    basis = by === 'revenue' ? '업체 회사 정보에 있는 그 회사의 매출 순서예요(내가 받은 돈이 아니에요)' : '업체 회사 정보의 직원 수 순서예요'
  } else if (by === 'oldest' || by === 'newest') {
    for (const r of live) {
      const d = (r.contract.signedAt ?? '').slice(0, 10)
      if (!isContractClient(r) || !/^\d{4}-\d{2}-\d{2}$/.test(d)) continue
      const t = Date.parse(`${d}T00:00:00Z`)
      rows.push({ name: r.companyName, value: `계약일 ${d}`, rank: by === 'oldest' ? -t : t })
    }
    what = by === 'oldest' ? '계약한 지 오래된 순서 —' : '최근에 계약한 순서 —'
    empty = '계약일을 적은 계약 고객이 아직 없어요 — 업체 화면 › 계약 칸에 적으면 줄 세워 드려요'
    basis = '계약 칸의 계약일 순서예요'
  } else {
    for (const r of live) {
      const facts = fundingFactsOf(r.fundingApplications)
      const late = r.fees.filter((f) => feeStateOf(f, today, facts) === 'overdue' && /^\d{4}-\d{2}-\d{2}$/.test(f.dueDate ?? '')).sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''))
      if (!late.length) continue
      const first = late[0]
      const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${first.dueDate}T00:00:00Z`)) / 86400000)
      rows.push({ name: r.companyName, value: `${first.label || '수금'} ${first.amount ? won(first.amount) : '금액 미정'} · 받을 날 ${md(first.dueDate ?? '')} · ${days}일 지남`, rank: days })
    }
    what = '받을 날이 오래 지난 순서 —'
    empty = '받을 날이 지난 돈이 있는 업체가 없어요'
    basis = '돈 탭에서 받을 날이 지났다고 뜨는 수금 항목 순서예요'
  }
  const res = listResult(ask, rows, what, link, '', empty)
  if (!rows.length) return res
  const top = [...rows].sort((a, b) => b.rank - a.rank)[0]
  return { ...res, title: `${ask.heard} — ${top.name}(${top.value.split(' · ')[0]})${rows.length > 1 ? ` · 모두 ${rows.length}곳` : ''}`, rows: res.rows.map((r, i) => ({ ...r, label: `${i + 1}. ${r.label}` })), notes: [...(res.notes ?? []).filter((n) => !/같은 기준/.test(n)), `${basis}(규칙 계산)`] }
}

export function runListAsk(ask: ListAsk, records: readonly ClientOpsRecord[], today: string, usable: (key: string) => boolean = () => true, /** D-1026 업무 일기 — '다시 연락할 잠재고객' 만 본다 */ journal: readonly JournalEntry[] | null = null, /** D-1129 직접 적은 매출 — '무슨 일로 벌었나' 만 본다(못 읽었으면 null) */ incomes: readonly Income[] | null = []): CommandResult {
  const live = records.filter((r) => r.archivedAt === null)
  const view = (key: ClientFilterKey) => ({ label: '고객 관리에서 보기', path: `/ops/clients?filter=${key}` })
  const board = { label: '영업 보드 열기', path: '/sales/board' }
  const pick = (key: ClientFilterKey) => filterClients([...live], key, today)

  if (ask.key === 'docs') {
    const rows = pick('docs').map((r) => {
      const s = requestSummary(r, today)
      return { name: r.companyName, value: s ? `받은 ${s.got}/${s.total} · ${askedWhen(s.waitingDays, s.due)}` : '요청함', rank: s?.waitingDays ?? 0 }
    })
    return listResult(ask, rows, '서류를 덜 받은', view('docs'), '', '서류를 부탁해 두고 아직 못 받은 업체가 없어요')
  }
  if (ask.key === 'unpaid') {
    const rows = pick('unpaid').map((r) => {
      const n = clientOpsProgress(r, today).unpaidNet
      return { name: r.companyName, value: won(n), rank: n }
    })
    return listResult(ask, rows, '받을 돈이 있는', view('unpaid'), `모두 ${won(rows.reduce((s, r) => s + r.rank, 0))}`, '받을 돈이 남은 업체가 없어요')
  }
  if (ask.key === 'overdue') {
    const rows = pick('overdue').map((r) => {
      const n = moneyPlanOf(r, today).overdue
      return { name: r.companyName, value: n > 0 ? won(n) : '금액 미정', rank: n }
    })
    return listResult(ask, rows, '받을 날이 지난', view('overdue'), '', '받을 날이 지난 돈이 있는 업체가 없어요')
  }
  if (ask.key === 'late') {
    const rows = pick('late').map((r) => ({ name: r.companyName, value: `${md(r.nextActionDueDate)} · ${r.nextAction.trim() || '다음 할 일'}`.slice(0, 60), rank: -Date.parse(r.nextActionDueDate || today) }))
    return listResult(ask, rows, '다음 약속이 지난', view('late'), '', '다음 약속이 지난 업체가 없어요')
  }
  if (ask.key === 'waiting') {
    const rows = pick('waiting').map((r) => {
      const labels = SERVICES.filter((s) => r.services[s.key]?.status === 'waiting_client').map((s) => s.label)
      return { name: r.companyName, value: labels.length ? labels.slice(0, 3).join(' · ') : '회신 대기', rank: labels.length }
    })
    return listResult(ask, rows, '고객 회신을 기다리는', view('waiting'), '', '고객 회신을 기다리는 업체가 없어요')
  }
  if (ask.key === 'module' && ask.kosme === 'semas' && semasInYear(today) && usable('policy-funding')) {
    const k = kosmeClients(live, today, 'semas')
    const rows = k.open.map((r, i) => ({ name: r.client.companyName, value: [r.fund || '확인부터', r.round ? `접수 ${r.round}` : '', r.offices[0] ?? ''].filter(Boolean).join(' · '), rank: -i }))
    const res = listResult(ask, rows, '올해 소상공인 자금에 신청할', { label: '소상공인 자금 공고 열기', path: '/tools/policy-funding/notice?of=semas' }, '', '올해 소상공인 자금 조건에 바로 맞는 업체가 아직 없어요')
    const rest = [k.check.length ? `확인할 곳 ${k.check.length}` : '', k.closed.length ? `안 되는 곳 ${k.closed.length}` : '', k.other ? `소상공인이 아닌 곳 ${k.other}` : '', k.unknown.length ? `업종 · 설립일을 몰라 못 본 곳 ${k.unknown.length}` : ''].filter(Boolean).join(' · ')
    return { ...res, notes: [...(res.notes ?? []).filter((n) => !n.startsWith('고객 관리 · 영업 보드와')), ...(rest ? [rest] : []), '소상공인 정책자금 2027년 공고 조건과 견준 것이에요 — 평가 통과를 뜻하지 않아요'] }
  }
  if (ask.key === 'module' && ask.kosme && ask.kosme !== 'semas' && kosmeInYear(today) && usable('policy-funding')) {
    const k = kosmeClients(live, today)
    const list = ask.kosme === 'again' ? [...k.open, ...k.check].filter((r) => r.again) : k.open
    const rows = list.map((r, i) => ({ name: r.client.companyName, value: [r.fund || '확인부터', r.again ? '지난해 떨어짐 · 올해 다시' : '', r.offices[0] ?? ''].filter(Boolean).join(' · '), rank: -i }))
    const res = listResult(ask, rows, ask.kosme === 'again' ? '올해 중진공에 다시 낼 수 있는' : '올해 중진공에 신청할', { label: '중진공 공고 열기', path: '/tools/policy-funding/notice' }, '', ask.kosme === 'again' ? '지난해 떨어진 중진공 신청 건이 적힌 업체가 없어요' : '올해 중진공 공고 조건에 바로 맞는 업체가 아직 없어요')
    const rest = [k.check.length ? `확인할 곳 ${k.check.length}` : '', k.closed.length ? `안 되는 곳 ${k.closed.length}` : '', k.unknown.length ? `업종 · 설립일을 몰라 못 본 곳 ${k.unknown.length}` : ''].filter(Boolean).join(' · ')
    return { ...res, notes: [...(res.notes ?? []).filter((n) => !n.startsWith('고객 관리 · 영업 보드와')), ...(rest && ask.kosme === 'open' ? [rest] : []), ...(kosmeOpensText(today) ? [kosmeOpensText(today)] : []), '중진공 2027년 공고 조건과 견준 것이에요 — 평가 통과를 뜻하지 않아요'] }
  }
  if (ask.key === 'module') {
    const want = new Set(ask.modules ?? [])
    const rows: Row[] = []
    for (const r of live) {
      const chips = cardRecoChips(r, today, 0, usable).filter((c) => want.has(c.key))
      if (!chips.length) continue
      rows.push({ name: r.companyName, value: chips.map((c) => `${c.label} · ${INSIGHT_TONE_LABEL[c.tone]}`).join(' / '), rank: chips.reduce((s, c) => s + (c.tone === 'good' ? 2 : 1), 0) })
    }
    const what = ask.heard.replace(/\s*업체$/, '')
    const res = listResult(ask, rows, what, { label: '고객 관리 열기', path: '/ops/clients' }, '', `${what} 업체가 아직 안 잡혀요 — 사업자등록증 · 재무제표 · 4대보험 명부를 받으면 판정해요`)
    return want.has('grants') ? { ...res, notes: [...(res.notes ?? []), '지원사업은 공고 목록과 맞춰 봐야 해서 지원사업 화면에서 봐 주세요'] } : res
  }
  if (ask.key === 'stage' && ask.stage) {
    const stage: SalesStage = ask.stage
    const now = new Date(`${today}T12:00:00`)
    const rows = groupBySalesStage([...live])[stage].map((r) => {
      const d = daysInStage(r, now)
      return { name: r.companyName, value: d === null ? SALES_STAGE_LABEL[stage] : d === 0 ? '오늘 옮김' : `${d}일째`, rank: d ?? -1 }
    })
    // D-952 오래 머문 곳만 — 영업 보드 '오래 머묾' 표시와 같은 날 수(SALES_STALE_DAYS)
    if (ask.stale) {
      const stale = rows.filter((r) => r.rank >= SALES_STALE_DAYS)
      const res = listResult(ask, stale, `${SALES_STAGE_LABEL[stage]} 단계에 ${SALES_STALE_DAYS}일 넘게 머문`, board, '', `${SALES_STAGE_LABEL[stage]} 단계에 ${SALES_STALE_DAYS}일 넘게 머문 업체가 없어요${rows.length ? ` (그 단계 ${rows.length}곳)` : ''}`)
      return { ...res, notes: [...(res.notes ?? []).filter((n) => !n.startsWith('고객 관리 · 영업 보드와')), `영업 보드 '오래 머묾' 과 같은 기준(그 단계로 옮긴 지 ${SALES_STALE_DAYS}일 넘음)이에요`] }
    }
    return listResult(ask, rows, `${SALES_STAGE_LABEL[stage]} 단계`, board, '', `${SALES_STAGE_LABEL[stage]} 단계에 있는 업체가 없어요`)
  }
  if (ask.key === 'count') {
    const contract = live.filter((r) => isContractClient(r)).length
    const prospect = live.filter((r) => isProspect(r)).length
    return {
      kind: 'client-list',
      ok: true,
      title: `계약 고객 ${contract}곳 · 잠재고객 ${prospect}곳`,
      heard: [ask.heard],
      rows: [
        { label: '계약 고객', value: `${contract}곳`, strong: true },
        { label: '잠재고객', value: `${prospect}곳` },
        { label: '모두', value: `${live.length}곳` },
      ],
      notes: ['고객 관리 옆 숫자와 같은 기준이에요(보관한 업체는 뺌)'],
      links: [{ label: '고객 관리 열기', path: '/ops/clients' }, board],
      aiText: `고객 수(규칙 계산): 계약 고객 ${contract}곳 · 잠재고객 ${prospect}곳 · 모두 ${live.length}곳`,
    }
  }
  if (ask.key === 'deadline') return deadlineResult(ask, live, today)
  if (ask.key === 'rank') return rankResult(ask, live, today)
  if (ask.key === 'seg') return segResult(ask, live, today)
  if (ask.key === 'work') return workResult(ask, live)
  if (ask.key === 'apply') return applyResult(ask, live, today)
  if (ask.key === 'hire') return hireResult(ask, live, today)
  if (ask.key === 'docq') return docQueryResult(ask, live, today)
  if (ask.key === 'cert') return certResult(ask, live, today)
  if (ask.key === 'keep') return keepResult(ask, live, today)
  if (ask.key === 'handed') return handedResult(ask, live, today)
  if (ask.key === 'span') return tookResult(ask, records)
  if (ask.key === 'near') return nearResult(ask, live, today, journal ?? null)
  if (ask.key === 'care' && ask.care === 'loose') {
    if (!journal) return { kind: 'client-list', ok: false, title: '업무 일기를 읽지 못해 지금은 알 수 없어요 — 잠시 뒤 다시 물어봐 주세요', heard: [ask.heard], rows: [], links: [], aiText: '' }
    // 지난주 월요일부터 오늘까지 — 화면의 [지난주] · [이번 주] 를 합친 것
    const span = { from: reviewPeriod('last', today).from, to: today, label: '지난주 · 이번 주' }
    const rows = journalReview(journal, live, today, span).loose.map((x, n) => ({ name: x.record.companyName, value: `${md(x.date)}에 이야기 · 다음 비어 있음`, rank: -n }))
    const res = listResult(ask, rows, '이야기했는데 다음이 비어 있는', { label: '주간 돌아보기 열기', path: '/journal/week' }, '', '지난주 · 이번 주에 이야기한 곳은 모두 다음이 정해져 있어요')
    return { ...res, notes: ['지난주 월요일부터 오늘까지 업무 일기 · 미팅 기록에 적힌 곳만 봤어요', ...(rows.length ? ['주간 돌아보기에서 바로 다음 약속을 잡을 수 있어요'] : [])] }
  }
  if (ask.key === 'care' && ask.care === 'again') {
    // 업무 일기(어제 통화 · 잡아 둔 할 일)를 못 봤으면 목록을 지어내지 않는다
    if (!journal) return { kind: 'client-list', ok: false, title: '업무 일기를 읽지 못해 지금은 알 수 없어요 — 잠시 뒤 다시 물어봐 주세요', heard: [ask.heard], rows: [], links: [board], aiText: '' }
    const items = recontacts([...live], today, '', journalTouch(journal, today))
    const rows = items.map((x, n) => ({ name: x.record.companyName, value: `${SALES_STAGE_LABEL[salesStageOf(x.record)]} · ${x.title}`, rank: -n }))
    const res = listResult(ask, rows, '다시 연락할', board, '', '지금 다시 연락할 잠재고객이 없어요 — 상담 · 제안 뒤 조용해지면 보여요', '잠재고객')
    return { ...res, links: [...res.links, { label: '보낼 안내 판 열기', path: '/?notices=1' }], notes: [...(res.notes ?? []).filter((n) => !/같은 기준/.test(n)), "영업 보드 '다시 연락할 곳' 과 같은 목록이에요 — 다음 약속을 잡아 둔 곳 · 얼마 전 연락한 곳은 뺐어요"] }
  }
  if (ask.key === 'care') {
    // D-786 오늘 화면 '안부 챙길 계약 고객' 칸과 같은 목록 · 같은 순서(급한 것 → 재계약 → 1주년 → 조용한 순)
    const items = careList([...live], today, journal ? journalTouch(journal, today) : null).filter((i) => !ask.care || i.reason === ask.care)
    const what = ask.care === 'renewal' ? '재계약을 챙길' : ask.care === 'anniversary' ? '계약 1주년이 가까운' : ask.care === 'quiet' ? '한 달 넘게 조용한' : '챙길'
    const rows = items.map((i, n) => ({ name: i.companyName, value: i.text.slice(0, 70), rank: -n }))
    const res = listResult(ask, rows, what, { label: '오늘 화면에서 챙기기', path: '/' }, '', ask.care === 'renewal' ? '재계약을 챙길 업체가 지금은 없어요 — 끝나는 날 30일 전부터 보여요' : '지금 따로 챙길 계약 고객이 없어요', ask.care ? '업체' : '계약 고객')
    // '챙길 고객' 이 오늘 연락할 곳(보낼 안내)을 뜻할 수도 있어 그 판으로 가는 길도 같이
    return { ...res, links: [...res.links, { label: '보낼 안내 판 열기', path: '/?notices=1' }], notes: [...(res.notes ?? []).filter((n) => !/같은 기준/.test(n)), "오늘 화면 '안부 챙길 계약 고객' 칸과 같은 목록이에요(규칙 계산)"] }
  }
  // D-1129 무슨 일로 벌었나 — 매출 화면의 그 창과 같은 셈 · 같은 기간
  if (ask.key === 'earn') {
    const at = ask.range ? { ...ask.range, say: ask.lookLabel ?? '' } : workSpan(ask.look === 'all' ? 'all' : 'recent', today)
    const open = { label: '무슨 일로 벌었나 열기', path: ask.range ? `/money?look=1&from=${ask.range.from}&to=${ask.range.to}&span=${encodeURIComponent(ask.lookLabel ?? '')}` : `/money?look=${ask.look === 'all' ? 'all' : '1'}` }
    if (!incomes) return { kind: 'client-list', ok: false, title: '매출 기록을 읽지 못해 지금은 셀 수 없어요 — 잠시 뒤 다시 물어봐 주세요', heard: [ask.heard], rows: [], links: [open], aiText: '' }
    const l = workLook(records, incomes, at.from, spanEnd(at.to, today))
    const when = ask.range ? at.say : ask.look === 'all' ? '지금까지' : '최근 1년 동안'
    const first = l.rows.find((r) => !unknownWork(r.name) && r.amount > 0)
    const blur = l.rows.filter((r) => unknownWork(r.name)).reduce((n, r) => n + r.amount, 0)
    const sorted = [...l.rows].sort((a, b) => b.amount - a.amount)
    const title = !l.rows.length ? `${when} 받은 돈이 없어요` : l.total <= 0 ? `${when} 받은 돈보다 돌려준 돈이 많아요` : !first ? `${when} ${wonShortText(l.total)} 받았는데, 무슨 일의 돈인지 적혀 있지 않아요` : blur > first.amount ? `${when} ${wonShortText(l.total)} 가운데 ${josa(wonShortText(blur), '은/는')} 무슨 일의 돈인지 안 적혀 있고, 적힌 것 중에는 ${josa(first.name, '이/가')} 가장 많아요 — ${wonShortText(first.amount)}` : `${when} ${josa(first.name, '으로/로')} 가장 많이 받았어요 — ${wonShortText(first.amount)}`
    const rows: CommandRow[] = sorted.slice(0, 6).map((r) => ({ label: r.name, value: `${wonShortText(r.amount)}${r.clients.length ? ` · ${r.clients.length}곳` : ''}`, strong: r === first }))
    return {
      kind: 'client-list',
      ok: true,
      title,
      heard: [ask.heard],
      rows,
      notes: blur ? ['무슨 일의 돈인지 모르는 줄은 따로 모았어요 — 업체 화면 수금 탭에서 그 줄을 고칠 때 ‘무슨 일의 돈’ 을 고르면 나뉘어요'] : [],
      links: [open],
      aiText: l.rows.length ? [`무슨 일로 벌었나(규칙 계산 · 그대로 · ${when}): 모두 ${wonShortText(l.total)}`, ...rows.map((r) => `- ${r.label}: ${r.value}`)].join('\n') : '',
    }
  }
  if (ask.key === 'look') {
    // 답과 같은 기간으로 연다
    const open = { label: '영업 돌아보기 열기', path: ask.range ? `/sales/board?look=1&from=${ask.range.from}&to=${ask.range.to}&span=${encodeURIComponent(ask.lookLabel ?? '')}` : `/sales/board?look=${ask.look === 'year' || ask.look === 'all' ? ask.look : '1'}` }
    // 만난 곳 · 첫 연락은 업무 일기에서 센다 — 못 읽었으면 지어내지 않는다
    if (!journal) return { kind: 'client-list', ok: false, title: '업무 일기를 읽지 못해 지금은 셀 수 없어요 — 잠시 뒤 다시 물어봐 주세요', heard: [ask.heard], rows: [], links: [open], aiText: '' }
    const l = salesLook(records, journal, ask.look ?? 'q', today, ask.range ? { ...ask.range, label: ask.lookLabel ?? '' } : undefined)
    const rows: CommandRow[] = l.came
      ? [
          { label: '새로 옴 → 계약', value: `새로 온 ${l.came}곳 · 만난 ${l.met}곳 · 제안한 ${l.offered}곳 · 계약 ${l.signed}곳`, strong: true },
          ...l.sources.slice(0, 3).map((s) => ({ label: s.name, value: sourceLine(s) })),
          ...(l.first?.none ? [{ label: '상담 신청', value: `${l.first.n}곳 가운데 연락한 기록이 없는 곳 ${l.first.none}곳` }] : []),
          ...l.stops.filter((s) => s.list.length).map((s) => ({ label: `멈춘 곳 · ${s.label}`, value: `${s.list.length}곳` })),
          ...(l.whys.length ? [{ label: '왜 안 됐나', value: l.whys.slice(0, 3).map((w) => `${w.label} ${w.list.length}곳`).join(' · ') }] : []),
        ]
      : []
    const title = lookTitle(l)
    return {
      kind: 'client-list',
      ok: true,
      title,
      heard: [ask.heard],
      rows,
      notes: [...(l.came ? ['그때 새로 온 곳이 지금 어디까지 갔는지 센 것이에요'] : []), ...(l.blank.length ? [`까닭을 안 적은 곳이 ${l.blank.length}곳 있어요 — 돌아보기에서 눌러 둘 수 있어요`] : []), ...(l.skipped ? [`처음부터 계약 고객이거나 목록에서 옮겨 온 ${l.skipped}곳은 빼고 셌어요`] : [])],
      links: [open],
      aiText: [`영업 돌아보기(규칙 계산 · 그대로): ${title}`, ...rows.map((r) => `- ${r.label}: ${r.value}`), ...(l.tip ? [`- ${l.tip.text}`] : [])].join('\n'),
    }
  }
  // D-785 영업 현황 — 영업 보드 칸마다 몇 곳 · 진행 중 · 이번 달 계약
  const g = groupBySalesStage([...live])
  const flow = salesInFlow([...live])
  const ym = today.slice(0, 7)
  const wonThisMonth = live.filter((r) => signedInMonth(r, ym)).length
  const rows: CommandRow[] = [{ label: '진행 중인 영업', value: `${flow.list.length}곳`, strong: true }]
  for (const s of SALES_STAGE_ORDER) {
    if (s === 'contracted') continue
    const list = g[s]
    if (!list.length) continue
    rows.push({ label: SALES_STAGE_LABEL[s], value: `${list.length}곳 — ${list.slice(0, 3).map((r) => r.companyName).join(' · ')}${list.length > 3 ? ' …' : ''}`.slice(0, 80) })
  }
  rows.push({ label: '이번 달 계약', value: `${wonThisMonth}곳` })
  const title = `진행 중인 영업 ${flow.list.length}곳 · 이번 달 계약 ${wonThisMonth}곳`
  return {
    kind: 'client-list',
    ok: true,
    title,
    heard: [ask.heard],
    rows,
    notes: ['영업 보드와 같은 기준이에요(보류 · 이탈은 진행 중에서 뺌)'],
    links: [board],
    aiText: [`영업 현황(규칙 계산 · 그대로): ${title}`, ...rows.slice(1).map((r) => `- ${r.label}: ${r.value}`)].join('\n'),
  }
}

/**
 * D-885 서류로 여러 업체 — 서류함 · 달력이 쓰는 값 그대로(받음 · 서류에 찍힌 끝 날 · 발급일 + 유효 개월). 거르기만 한다(새 계산 0).
 */
function docQueryResult(ask: ListAsk, live: readonly ClientOpsRecord[], today: string): CommandResult {
  const q = ask.doc?.q ?? 'soon'
  const word = (ask.doc?.word ?? '').replace(/\s+/g, '')
  const flat = (x: string) => x.replace(/\([^)]*\)/g, '').replace(/[\s·・,.]/g, '')
  const link = { label: '고객 관리 열기', path: '/ops/clients' }
  const docsLink = (id: string) => `/ops/clients/${encodeURIComponent(id)}?tab=docs`
  const hit = (label: string, key: string) => !word || flat(label).includes(word) || (BUILTIN_NAME_HINTS[key]?.test(word) ?? false)
  if (q === 'have' || q === 'lack' || q === 'allIn') {
    let rows: { name: string; value: string; id: string }[]
    if (q === 'allIn') {
      // 부탁했거나 시작한 업무에 필요한 서류가 있었고, 지금 남은 것이 없는 업체('서류 덜 받은 업체' 의 반대 — 같은 함수)
      rows = live.flatMap((r) => {
        const reqs = openRequests(r).map((x) => requestProgress(r, x, today))
        const started = SERVICE_KEYS.filter((k) => isServiceStarted(serviceStateOf(r.services, k).status))
        if (!reqs.length && !started.length) return []
        const left = reqs.reduce((n, p) => n + p.pending.length, 0) + started.reduce((n, k) => n + missingDocumentsFor(r, k, today).length, 0)
        const prog = clientOpsProgress(r, today)
        return left === 0 ? [{ name: r.companyName, value: `남은 서류 없음 · 쓸 수 있는 서류 ${prog.documentsUsable}/${prog.documentsTotal}`, id: r.id }] : []
      })
    } else {
      rows = live.flatMap((r) => {
        const metas = allDocumentMetas(r).filter((m) => hit(m.label, m.key))
        const got = metas.filter((m) => r.documents[m.key]?.received)
        if (q === 'have') return got.length ? [{ name: r.companyName, value: got.map((m) => m.label).slice(0, 2).join(' · ') + (r.documents[got[0].key]?.issuedAt ? ` · ${r.documents[got[0].key]?.issuedAt} 발급` : ''), id: r.id }] : []
        return got.length ? [] : [{ name: r.companyName, value: metas.length ? `${metas[0].label} 아직 없음` : '그 서류 칸이 없어요', id: r.id }]
      })
    }
    const what = q === 'allIn' ? '서류를 다 받은' : q === 'have' ? `${ask.doc?.word} 받은` : `${ask.doc?.word} 없는`
    const sorted = rows.sort((a, b) => a.name.localeCompare(b.name))
    const title = sorted.length ? `${what} 업체 ${sorted.length}곳(모두 ${live.length}곳 가운데)` : `${what} 업체가 지금은 없어요`
    return {
      kind: 'client-list',
      ok: true,
      title,
      heard: [ask.heard],
      rows: sorted.slice(0, MAX).map((r, i) => ({ label: r.name, value: r.value, strong: i === 0 })),
      notes: [...(sorted.length > MAX ? [`그 밖에 ${sorted.length - MAX}곳 — 고객 관리에서 볼 수 있어요`] : []), q === 'allIn' ? '서류를 부탁했거나 시작한 업무가 있는 업체 가운데 남은 서류가 없는 곳이에요(서류함과 같은 기준)' : '서류함의 받음 표시 기준이에요(보관한 업체는 뺌)'],
      links: [...(sorted.length === 1 ? [{ label: `${sorted[0].name} 서류함 열기`, path: docsLink(sorted[0].id) }] : []), q === 'lack' ? { label: '서류 덜 받은 업체 보기', path: '/ops/clients?filter=docs' } : link],
      aiText: [`${title}(규칙 계산 · 그대로)`, ...sorted.slice(0, 20).map((r) => `- ${r.name}: ${r.value}`)].join('\n'),
    }
  }
  // D-887 받은 날로 — 서류함에 넣은 기록(올리기 기록 — 업체 화면 '방금 올린 서류' 와 같은 줄)을 기간으로 거르기만
  if (q === 'recent') {
    const span = ask.doc?.span ?? 'recent'
    const plus = (d: string, n: number) => {
      const t = new Date(`${d}T00:00:00Z`)
      t.setUTCDate(t.getUTCDate() + n)
      return t.toISOString().slice(0, 10)
    }
    const range = span === 'today' ? { from: today, to: today } : span === 'yesterday' ? { from: plus(today, -1), to: plus(today, -1) } : spanRange(span, today)
    const got = live
      .flatMap((r) => (r.docUploads ?? []).flatMap((log) => log.placed.map((p) => ({ r, day: localDay(log.at), label: p.label, file: p.fileName }))))
      .filter((x) => x.day >= range.from && x.day <= range.to)
      .sort((a, b) => b.day.localeCompare(a.day) || a.r.companyName.localeCompare(b.r.companyName))
    const firms = new Set(got.map((x) => x.r.id)).size
    const title = got.length ? `${ask.heard} ${got.length}건 · 업체 ${firms}곳` : `${ask.heard}가 없어요`
    return {
      kind: 'client-list',
      ok: true,
      title,
      heard: [ask.heard],
      rows: got.slice(0, MAX).map((x, i) => ({ label: `${Number(x.day.slice(5, 7))}/${Number(x.day.slice(8))} · ${x.r.companyName}`, value: `${x.label} — ${x.file}`.slice(0, 80), strong: i === 0 })),
      notes: [...(got.length > MAX ? [`그 밖에 ${got.length - MAX}건 — 업체 서류함에서 볼 수 있어요`] : []), '서류함에 파일을 넣은 기록이에요(받음 표시만 한 것 · 고객이 올리고 아직 넣지 않은 서류는 뺌)'],
      // 고객이 올리고 아직 넣지 않은 서류는 다른 목록이다 — 그 말로 바로 물을 수 있게
      says: ['고객이 올린 서류 뭐 있어'],
      links: [...(firms === 1 ? [{ label: `${got[0].r.companyName} 서류함 열기`, path: docsLink(got[0].r.id) }] : []), link],
      aiText: [`${title}(규칙 계산 · 그대로)`, ...got.slice(0, 20).map((x) => `- ${x.day} ${x.r.companyName}: ${x.label}`)].join('\n'),
    }
  }
  // 만료 — 유효기간을 따질 서류 전부(달력 '서류 만료' 와 같은 목록 + 이미 지난 것)
  const ym = today.slice(0, 7)
  const next = (() => {
    const y = Number(today.slice(0, 4))
    const m = Number(today.slice(5, 7))
    return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
  })()
  const all = live.flatMap((r) => documentsWithExpiry(r, today).filter((x) => hit(x.meta.label, x.meta.key)).map((x) => ({ r, label: x.meta.label, end: x.view.expiresOn, left: x.view.daysLeft ?? 0, expired: x.view.expired, soon: x.view.expiringSoon })))
  const picked = all
    .filter((x) => (q === 'expired' ? x.expired : q === 'renew' ? x.expired || x.soon : q === 'month' ? x.end.slice(0, 7) === ym : q === 'nextMonth' ? x.end.slice(0, 7) === next : !x.expired && x.soon))
    .sort((a, b) => a.left - b.left || a.r.companyName.localeCompare(b.r.companyName))
  const when = (d: number) => (d === 0 ? '오늘까지' : d > 0 ? `${d}일 남음` : `${-d}일 지남`)
  const what = `${ask.heard}`
  const firms = new Set(picked.map((x) => x.r.id)).size
  const title = picked.length ? `${what} ${picked.length}건 · 업체 ${firms}곳` : `${what}${/서류$/.test(what) ? '가' : josa(what, '이/가').slice(what.length)} 지금은 없어요`
  return {
    kind: 'client-list',
    ok: true,
    title,
    heard: [ask.heard],
    rows: picked.slice(0, MAX).map((x, i) => ({ label: `${x.r.companyName} · ${x.label}`, value: `${x.end}까지 · ${when(x.left)}`, strong: i === 0 })),
    notes: [
      ...(picked.length > MAX ? [`그 밖에 ${picked.length - MAX}건 — 달력 · 서류함에서 볼 수 있어요`] : []),
      q === 'soon' ? '30일 안에 끝나는 서류예요(서류함 · 달력과 같은 기준 · 이미 새로 받은 서류는 뺌)' : '서류에 적힌 유효기간 · 발급일 기준이에요(서류함 · 달력과 같은 계산 · 이미 새로 받은 서류는 뺌)',
      ...(all.length === 0 ? ['유효기간을 따질 서류가 아직 없어요 — 받은 서류의 발급일 · 유효기간이 적히면 여기서 보여요'] : []),
    ],
    links: [...(firms === 1 ? [{ label: `${picked[0].r.companyName} 서류함 열기`, path: docsLink(picked[0].r.id) }] : []), { label: '일정 열기', path: '/ops/calendar' }],
    aiText: [`${title}(규칙 계산 · 그대로)`, ...picked.slice(0, 20).map((x) => `- ${x.r.companyName} · ${x.label}: ${x.end}까지(${when(x.left)})`)].join('\n'),
  }
}

/** D-1110 곧 다시 신청할 인증 · 내야 할 연차료 — 보낼 안내 · 일정과 같은 날(keepRights). 여섯 달 안의 것을 가까운 차례로 */
/** D-1120 전문가에게 넘긴 일 — 아직 기다리는 것만 · 오래 소식이 없는 것부터 */
/**
 * D-1121 가는 김에 들를 곳 — 약속 나서기 창과 같은 함수. 지역을 말했으면 그 시 · 군 · 구, 업체를 말했으면 그 업체가 있는 곳,
 * 날만 말했거나 아무것도 말하지 않았으면 그날(가장 가까운) 방문 약속이 있는 곳.
 */
function nearResult(ask: ListAsk, live: readonly ClientOpsRecord[], today: string, journal: readonly JournalEntry[] | null): CommandResult {
  const none = (title: string, notes: string[] = []): CommandResult => ({ kind: 'client-list', ok: false, title, heard: [ask.heard], rows: [], notes, links: [{ label: '고객 관리 열기', path: '/ops/clients' }], aiText: '' })
  const visits = live.filter((r) => !r.archivedAt && goKindOf(r.nextAction) === 'visit' && r.nextActionDueDate >= today && (!ask.nearDay || r.nextActionDueDate === ask.nearDay)).sort((a, b) => a.nextActionDueDate.localeCompare(b.nextActionDueDate))
  const pickDay = (area: Area): string => ask.nearDay || (visits.find((v) => nearLevel(area, visitArea(v)) > 0)?.nextActionDueDate ?? today)
  let blocks: { area: Area; list: NearList }[] = []
  let day = ask.nearDay || ''
  if (ask.nearClient) {
    const r = live.find((c) => c.id === ask.nearClient)
    if (!r) return none('그 업체를 찾지 못했어요')
    const v = visits.find((x) => x.id === r.id)
    const area = v ? visitArea(v) : areaOf(r.businessAddress)
    if (!area) return none(`${r.companyName} — ${v && placeOf(v).from === 'typed' ? '만나는 곳이 어느 시 · 군 · 구인지' : '주소에서 시 · 군 · 구를'} 못 읽어 근처를 찾지 못했어요`, ['주소를 시 · 군 · 구부터 적어 두거나, 지역을 넣어 물어봐 주세요'])
    day = day || v?.nextActionDueDate || today
    blocks = [{ area, list: nearStops(live, area, day, today, journal, [r.id]) }]
  } else if (ask.nearUnread) {
    // 읍 · 면 · 동 · 신도시 이름 — 고객 주소에 그 이름이 한 도시로만 나오면 그곳
    const word = ask.nearUnread
    const spots = new Map<string, Area>()
    for (const r of live) {
      const a = !r.archivedAt && r.businessAddress.split(/[\s,()]+/).some((w) => w.startsWith(word)) ? areaOf(r.businessAddress) : null
      if (a) spots.set(areaLabel(a), a)
    }
    if (spots.size !== 1) return none(`'${word}'${particle(word, '이/가')} 어느 시 · 군 · 구인지 몰라요`, ["'청주 흥덕구 가는 김에 들를 곳' 처럼 시 · 군 · 구로 말씀해 주세요"])
    const area = [...spots.values()][0]
    day = pickDay(area)
    blocks = [{ area, list: nearStops(live, area, day, today, journal, []) }]
  } else if (ask.nearArea) {
    const homes = live.filter((r) => !r.archivedAt).map((r) => areaOf(r.businessAddress)).filter((a): a is Area => !!a)
    const said = ask.nearPlace || areaLabel(ask.nearArea)
    const found = pinArea(ask.nearArea, ask.nearCities ?? [], [...visits.map(visitArea).filter((a): a is Area => !!a), ...homes])
    if (found === 'many') return none(`${said}${particle(said, '은/는')} 여러 곳에 있어 어디인지 몰라요`, [`'${ask.nearCities?.length ? `${ask.nearCities[0]} ${said}` : `${said === '고성' ? '경남' : '경기'} ${said}`} 가는 김에 들를 곳' 처럼 앞에 시 · 도를 붙여 말씀해 주세요`])
    if (!found || !homes.some((a) => nearLevel(found, a) > 0)) return none(`${said} 쪽에 주소가 적힌 고객이 없어요`, ['업체 기록의 주소로만 찾아요'])
    day = pickDay(found)
    blocks = [{ area: found, list: nearStops(live, found, day, today, journal, []) }]
  } else {
    const v = visits.find((x) => visitArea(x))
    if (!v)
      return visits.length
        ? none('찾아가는 곳이 어느 시 · 군 · 구인지 못 읽었어요', ["'청주 가는 김에 들를 곳' 처럼 지역을 넣어 물어보셔도 돼요"])
        : none(`${ask.nearDay ? '그날' : '앞으로'} 찾아가는 약속이 없어요`, ["'청주 가는 김에 들를 곳' 처럼 지역을 넣어 물어보셔도 돼요"])
    day = v.nextActionDueDate
    blocks = nearForDay(live, day, today, journal)
  }
  const seen = new Set<string>()
  const all = [...blocks.flatMap((b) => b.list.here), ...blocks.flatMap((b) => b.list.around)].filter((s) => !seen.has(s.record.id) && !!seen.add(s.record.id))
  const where = blocks.map((b) => areaLabel(b.area)).join(' · ')
  const blind = blocks[0]?.list.blind ?? 0
  return {
    kind: 'client-list',
    ok: true,
    title: all.length ? `${day > today ? `${md(day)} ` : ''}${where} 가는 김에 들를 곳 ${all.length}곳` : `${where} 쪽에 지금 들를 까닭이 있는 고객은 없어요`,
    heard: [`${where} 가는 김에 들를 곳`],
    rows: all.slice(0, MAX).map((s, i) => ({ label: s.record.companyName, value: `${areaLabel(s.area)} · ${s.whys[0].text}`, strong: i === 0 })),
    notes: [
      ...(all.length > MAX ? [`그 밖에 ${all.length - MAX}곳이 더 있어요`] : []),
      '안 온 서류 · 반응 확인 · 안부 · 다시 연락할 때가 된 곳만 골랐어요',
      ...(journal ? [] : ['업무 일기를 못 읽어 안부 · 다시 연락할 곳은 빼고 봤어요']),
      ...(blind ? [`주소에서 시 · 군 · 구를 못 읽어 보지 못한 곳이 ${blind}곳 있어요`] : []),
    ],
    links: all.length ? all.slice(0, 2).map((s) => ({ label: `${s.record.companyName} 열기`, path: `/ops/clients/${encodeURIComponent(s.record.id)}` })) : [{ label: '고객 관리 열기', path: '/ops/clients' }],
    aiText: '',
  }
}

/** 말한 지역을 한 곳으로 — '중구 · 광주 · 고성' 처럼 여러 곳에 있는 이름은 가는 약속 · 고객이 있는 쪽이 하나뿐일 때만 그곳으로 */
function pinArea(said: Area, cities: readonly string[], known: readonly Area[]): Area | 'many' | null {
  if (cities.length) {
    const hit = [...new Map(known.filter((a) => a.gu === said.gu && cities.includes(a.city)).map((a) => [a.city, a])).values()]
    return hit.length === 1 ? hit[0] : 'many'
  }
  if (said.city && !said.wide) {
    const wides = [...new Set(known.filter((a) => a.city === said.city).map((a) => a.wide))]
    return wides.length === 1 && wides[0] ? { ...said, wide: wides[0] } : 'many'
  }
  return said
}

function handedResult(ask: ListAsk, live: readonly ClientOpsRecord[], today: string): CommandResult {
  const rows = handedList(live, ask.role ?? null, today)
  const quiet = rows.filter((x) => x.quiet).length
  const first = rows[0]
  return {
    kind: 'client-list',
    ok: true,
    title: rows.length ? `${ask.heard} ${rows.length}건${quiet ? ` — ${quiet}건은 소식이 없어 여쭤볼 때예요` : ''}` : `${ask.heard} — 지금 기다리는 일이 없어요`,
    heard: [ask.heard],
    rows: rows.slice(0, MAX).map((x, i) => ({ label: x.record.companyName, value: `${x.work.what} · ${expertCall(x.work)} · ${handedState(x.work, today)}`, strong: i === 0 })),
    notes: [
      ...(rows.length > MAX ? [`그 밖에 ${rows.length - MAX}건이 더 있어요`] : []),
      ...(rows.length ? [] : ["업체 화면 [더보기] › '전문가에게 넘긴 일' 에 적어 두면 여기 모여요"]),
    ],
    links: first ? [{ label: `${first.record.companyName} 열기`, path: `/ops/clients/${encodeURIComponent(first.record.id)}?handed=${encodeURIComponent(first.work.id)}` }] : [{ label: '고객 관리 열기', path: '/ops/clients' }],
    aiText: '',
  }
}

/** D-1126 앞서 끝낸 같은 업무에서 — 며칠 걸렸나 · 얼마에 계약했나(종료한 고객의 기록도 센다) */
function tookResult(ask: ListAsk, records: readonly ClientOpsRecord[]): CommandResult {
  const { of, name } = ask.spanAsk!
  const past = of === 'days' ? pastDays(records, name) : pastFees(records, name)
  const say = (n: number) => (of === 'days' ? `${n}일` : offerFeeText(n))
  const text = past ? (of === 'days' ? `${pastDaysText(past)} 걸렸어요` : `${pastFeesText(past, (n) => offerFeeText(n))}이에요`) : ''
  return {
    kind: 'client-list',
    ok: true,
    title: past ? `${name} — ${text}` : of === 'days' ? `${name} — 걸린 날을 셀 수 있는 기록이 아직 없어요` : `${name} — 제안서에 금액을 적고 계약한 기록이 아직 없어요`,
    heard: [name],
    rows: (past?.rows ?? []).slice(0, MAX).map((x, i) => ({ label: x.company, value: `${say(x.value)}${x.on ? ` · ${Number(x.on.slice(0, 4))}년 ${Number(x.on.slice(5, 7))}월 ${of === 'days' ? '완료' : '계약'}` : ''}`, strong: i === 0 })),
    notes: [
      ...(past && past.rows.length > MAX ? [`그 밖에 ${past.rows.length - MAX}곳이 더 있어요`] : []),
      of === 'days' ? "업무를 '진행 중' 으로 바꾼 날부터 '완료' 로 바꾼 날까지 세었어요" : '계약 완료한 제안서에 적은 한 번 받는 금액만 보았어요',
    ],
    links: [{ label: '고객 관리 열기', path: '/ops/clients' }],
    aiText: '',
  }
}

function keepResult(ask: ListAsk, live: readonly ClientOpsRecord[], today: string): CommandResult {
  const ours = live.filter((r) => contractStageOf(r.status) !== 'pre')
  const only = (k: KeepKind): boolean => !ask.keepKinds?.length || ask.keepKinds.includes(k)
  const until = addDaysLocal(today, 183)
  const rows = [
    ...ours.flatMap((r) => keepDues(r, today).filter((d) => !d.done && only(d.right.kind) && until >= d.by).map((d) => ({ r, d, other: '', on: d.ends < today ? d.graceOn || d.ends : today > d.by ? d.ends : d.by }))),
    // 이름 없이 '인증 · 확인서' 라고만 했으면 서류함에 유효기간이 있는 다른 것(HACCP · 중소기업확인서 …)도 같은 차례에
    ...(ask.keepRest
      ? live.flatMap((r) =>
          documentsWithExpiry(r, today)
            .filter((x) => /인증|확인서/.test(x.meta.label) && !/공동|금융|범용/.test(x.meta.label) && !isKeepDoc(x.meta.label) && x.view.expiresOn <= until)
            .map((x) => ({ r, d: null, other: `${x.meta.label} — ${md(x.view.expiresOn)}${x.view.expired ? '에 끝났어요' : '까지'}`, on: x.view.expiresOn })),
        )
      : []),
  ].sort((a, b) => a.on.localeCompare(b.on))
  const blank = ours.filter((r) => keepUnknown(r, today).some((x) => only(x.kind))).length
  const places = new Set(rows.map((x) => x.r.id)).size
  const say = (x: (typeof rows)[number]): string => {
    const { d } = x
    if (!d) return x.other
    if (d.half) return `${d.right.name} 등록료 — 나눠 냈으면 ${md(d.ends)}까지 두 번째 몫`
    if (d.year) return d.ends < today ? `${d.right.name} ${d.year}년차 연차료 — ${md(d.graceOn)}까지 더 내고 낼 수 있어요` : `${d.right.name} ${d.year}년차 연차료 — ${md(d.ends)} 전까지`
    if (d.ends < today) return `${d.right.name} — ${md(d.ends)}에 끝났어요`
    return d.by === d.ends ? `${d.right.name} — ${md(d.ends)}까지` : `${d.right.name} — ${today > d.by ? `신청할 날(${md(d.by)})이 지났어요` : `${md(d.by)}까지 다시 신청`} · ${md(d.ends)}에 끝나요`
  }
  return {
    kind: 'client-list',
    ok: true,
    title: rows.length ? `여섯 달 안에 챙길 인증 · 특허 ${rows.length}건(${places}곳)` : '여섯 달 안에 챙길 인증 · 특허가 없어요',
    heard: [ask.heard],
    rows: rows.slice(0, MAX).map((x, i) => ({ label: x.r.companyName, value: say(x), strong: i === 0 })),
    notes: [
      ...(rows.length > MAX ? [`그 밖에 ${rows.length - MAX}건이 더 있어요 — 일정 달력에서 볼 수 있어요`] : []),
      ...(blank ? [`날짜를 몰라 못 본 업체 ${blank}곳이 있어요 — 업체 화면 [더보기] › '인증 · 특허 이어 가기' 에 적으면 들어와요`] : []),
      '계약한 고객의 회사 정보 · 받은 서류에 적힌 날짜 기준이에요',
    ],
    links: [...(places === 1 ? [{ label: `${rows[0].r.companyName} 열기`, path: `/ops/clients/${encodeURIComponent(rows[0].r.id)}?keep=1` }] : []), { label: '일정 열기', path: '/ops/calendar' }],
    aiText: '',
  }
}

/** D-885 보유 인증으로 여러 업체 — 지원사업 맞추기와 같은 함수(credentialsOf). 인증을 적지 않은 업체 수는 한 줄로 따로 */
function certResult(ask: ListAsk, live: readonly ClientOpsRecord[], today: string): CommandResult {
  const want = ask.cert?.certs ?? []
  const have = ask.cert?.have ?? true
  const creds = live.map((r) => ({ r, c: credentialsOf(r, today) }))
  const unknown = creds.filter((x) => !x.c.known).length
  const names = (ks: readonly string[]) => ks.map((k) => CERT_LABEL[k as keyof typeof CERT_LABEL]).join(' · ')
  const rows = creds
    .filter((x) => (want.length ? (have ? want.some((k) => x.c.certs.includes(k)) : x.c.known && !want.some((k) => x.c.certs.includes(k))) : x.c.known && x.c.certs.length === 0))
    .map((x) => ({ name: x.r.companyName, value: x.c.certs.length ? `${names(x.c.certs)}${x.c.expired.length ? ` · 만료 ${names(x.c.expired)}` : ''}` : x.c.expired.length ? `만료 ${names(x.c.expired)}` : '적힌 인증 없음', id: x.r.id }))
    .sort((a, b) => a.name.localeCompare(b.name))
  const title = rows.length ? `${ask.heard} ${rows.length}곳(모두 ${live.length}곳 가운데)` : `${ask.heard}${josa('업체', '이/가').slice(2)} 지금은 없어요`
  return {
    kind: 'client-list',
    ok: true,
    title,
    heard: [ask.heard],
    rows: rows.slice(0, MAX).map((r, i) => ({ label: r.name, value: r.value, strong: i === 0 })),
    notes: [
      ...(rows.length > MAX ? [`그 밖에 ${rows.length - MAX}곳 — 고객 관리에서 볼 수 있어요`] : []),
      ...(unknown ? [`보유 인증을 적지 않아 못 본 업체 ${unknown}곳은 뺐어요 — 인증서를 서류함에 올리거나 회사 정보 '보유 인증' 칸에 적으면 들어와요`] : []),
      '회사 정보 · 올린 인증서에 적힌 것 기준이에요(만료된 인증은 뺌 · 지원사업 맞추기와 같은 기준)',
    ],
    links: [...(rows.length === 1 ? [{ label: `${rows[0].name} 열기`, path: `/ops/clients/${encodeURIComponent(rows[0].id)}` }] : []), { label: '고객 관리 열기', path: '/ops/clients' }],
    aiText: [`${title}(규칙 계산 · 그대로)`, ...rows.slice(0, 20).map((r) => `- ${r.name}: ${r.value}`)].join('\n'),
  }
}

/** 지나도 30일 동안 늦음으로 보이는 것(오늘 화면 '다가오는 마감' 과 같은 기준 — upcomingAgenda) */
const LATE_KINDS: ReadonlySet<ScheduleKind> = new Set(['task', 'funding', 'tool'])
const DEADLINE_DAYS = 14

/**
 * D-786 다가오는 마감 · 기한 — 달력 · 오늘 화면이 쓰는 일정(buildAllSchedule)에서 업무 마감 · 신청 마감 · 도구 기한 · 서류 만료만.
 * 약속(일정 묻기) · 받을 돈(돈 묻기)은 뺀다. 지나면 신청할 수 없는 기한(★)이 맨 위.
 * 기한 이름에 사람 이름이 들어갈 수 있어(직원 참여신청 기한) AI 에는 넘기지 않는다.
 */
function deadlineResult(ask: ListAsk, live: readonly ClientOpsRecord[], today: string): CommandResult {
  const link = { label: '일정 열기', path: '/ops/calendar' }
  const events = buildAllSchedule([...live], today).filter((e) => {
    if (e.done || e.daysLeft === null || e.kind === 'next' || e.kind === 'payment') return false
    if (e.daysLeft > DEADLINE_DAYS) return false
    return e.daysLeft >= 0 || (LATE_KINDS.has(e.kind) && e.daysLeft >= -30)
  })
  if (!events.length) return { kind: 'client-list', ok: true, title: `${DEADLINE_DAYS}일 안에 닥친 마감 · 기한이 없어요`, heard: [ask.heard], rows: [], links: [link], aiText: '' }
  const hard = (e: (typeof events)[number]) => e.kind === 'tool' && e.hard === true && (e.daysLeft ?? 0) >= 0 && (e.daysLeft ?? 0) <= 7
  const sorted = [...events].sort((a, b) => Number(hard(b)) - Number(hard(a)) || (a.daysLeft ?? 0) - (b.daysLeft ?? 0) || a.clientName.localeCompare(b.clientName))
  const when = (d: number) => (d === 0 ? '오늘' : d > 0 ? `D-${d}` : `${-d}일 지남`)
  const hardCount = sorted.filter(hard).length
  const lateCount = sorted.filter((e) => (e.daysLeft ?? 0) < 0).length
  return {
    kind: 'client-list',
    ok: true,
    title: `${DEADLINE_DAYS}일 안 마감 · 기한 ${sorted.length}건${hardCount ? ` · 놓치면 끝나는 기한 ${hardCount}건` : ''}${lateCount ? ` · 지난 것 ${lateCount}건` : ''}`,
    heard: [ask.heard],
    rows: sorted.slice(0, MAX).map((e, i) => ({ label: `${e.clientName} · ${md(e.date)}(${when(e.daysLeft ?? 0)})`, value: `${hard(e) ? '★ ' : ''}${e.title}`.slice(0, 80) + ` · ${SCHEDULE_KIND_LABEL[e.kind]}`, strong: i === 0 })),
    notes: [...(sorted.length > MAX ? [`그 밖에 ${sorted.length - MAX}건 — [${link.label}] 에서 모두 볼 수 있어요`] : []), ...(hardCount ? ['★ 는 지나면 신청할 수 없는 기한이에요'] : []), '달력 · 오늘 화면과 같은 일정이에요(규칙 계산) — 약속 · 받을 돈은 뺐어요'],
    links: [link],
    aiText: '',
  }
}
