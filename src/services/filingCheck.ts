/**
 * D-1101 세금 신고 전 확인 — 이번 신고에서 빠지기 쉬운 것을 고객이 담당 세무사께 그대로 전할 글 한 통.
 *
 * 직원이 늘었다 · 연구소가 있다 · 창업한 지 5년이 안 됐다는 것을 우리는 알고 있었는데, 그것이 실제 신고서에 들어갔는지까지
 * 이어지는 길이 없었다(몇 년 뒤 신고서를 받아 보고 '빠졌네요 · 돌려받으려면 경정청구' 라고 말하게 된다).
 *
 *  - 언제: 그 회사의 신고일 45일 전 ~ 이틀 전(12월 결산 법인 3/31 · 개인 5/31 · 결산월이 다르면 그 회사 날짜)
 *  - 무엇을: 업체 기록에 근거가 있는 것만 — 명부로 센 직원 평균 · 연구소 · 창업감면 기간. 근거가 없으면 묻지 않는다
 *    지난해 신고서에 이미 들어 있던 것은 뺀다(세무사가 알고 있다)
 *  - 글: 사실과 '들어가는지 확인' 까지만. 되는지 · 얼마인지는 세무사의 일이라 쓰지 않는다 — 우리가 센 금액은 나만 보는 줄(inner)에만
 *  - 보낸 뒤: 'greet:<신고하는 해>-tax' 표시 → 신고가 끝나면 지난해 서류 부탁에 신고서가 더해진다(yearDocs) → 받은 공제를 읽어 들어갔는지 다시 본다
 * 규칙 글(AI 아님) · 순수 함수.
 */
import { businessTypeOf, clientFacts, type ClientFacts } from '../tools/shared/clientPrefill'
import { headcountOf, headText, type RosterHeadcount } from '../tools/employment/lib/taxCredit'
import { judge } from '../tools/startupTax/lib/judgement'
import { startupCreditOverlap } from '../tools/startupTax/lib/rules'
import { contractStageOf, type ClientOpsRecord } from '../types/clientOps'
import { clientStartupJudgement, labYearOf, manwonText, reliefYears, rosterCredit } from './clientInsights'
import { customFactEntries, researchLabOf, usableFactValue } from './customerFacts'
import { customerWho } from './customerWho'
import { settleMonthOf } from './fiscalMonth'
import { GREET_PREFIX, GREET_WORD } from './greetMark'
import type { GreetRow, GreetSeason } from './greeting'
import { leftAs } from './leftClient'
import { talkedOn, type ContactTouch } from './recontact'
import { startupFormOf } from './scenarios'
import { reliefYearsOf } from './taxReturnDoc'
import { latestEmploymentRoster } from './toolResultGroups'
import { filingDate } from './yearDates'

export interface FilingItem {
  id: 'staff' | 'staffDown' | 'lab' | 'startup'
  /** 목록 줄의 짧은 말 */
  short: string
  /** 세무사께 전할 한 줄 — 사실 + 확인 부탁 */
  ask: string
  /** 나만 보는 한 줄 — 우리가 센 금액 · 지난 신고서 */
  inner: string
}

export interface FilingCheck {
  /** 신고하는 날 */
  date: string
  /** '2026년분 법인세 신고' */
  name: string
  /** 신고서가 다루는 해 */
  year: number
  /** 보낸 표시 열쇠 */
  mark: string
  items: FilingItem[]
  /** 창업감면과 고용 세액공제를 같은 해에 함께 받지 못할 수 있는 회사(2025년 이후 창업) */
  overlap: boolean
}

/** 며칠 전부터 · 며칠 전까지 */
export const FILING_AHEAD = 45
export const FILING_LATE = 2

const between = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)
const ymText = (d: string): string => `${Number(d.slice(0, 4))}년 ${Number(d.slice(5, 7))}월`
const mdText = (d: string): string => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`

/** 이 회사가 다음에 하는 세금 신고 — 법인인지 개인인지 모르면 null(날짜가 두 달 다르다) */
export function nextFiling(record: ClientOpsRecord, facts: Pick<ClientFacts, 'businessType'>, today: string): Pick<FilingCheck, 'date' | 'name' | 'year' | 'mark'> & { calendar: boolean } | null {
  const type = facts.businessType
  if (type !== 'corporation' && type !== 'individual') return null
  const founded = usableFactValue(record, 'establishedAt')
  const settle = type === 'corporation' ? (settleMonthOf(record) ?? 12) : 12
  const date = filingDate(type, today, founded, settle === 12 ? null : settle).date
  // 신고서가 다루는 해 — 법인은 결산한 달이 든 해(신고일 석 달 앞), 개인은 지난해
  const year = type === 'individual' ? Number(date.slice(0, 4)) - 1 : Number(new Date(Date.parse(`${date}T00:00:00Z`) - 100 * 86_400_000).toISOString().slice(0, 4))
  const mark = `${GREET_PREFIX}${date.slice(0, 4)}-tax`
  if (type === 'individual') return { date, year, mark, name: `${year}년분 종합소득세 신고`, calendar: true }
  return { date, year, mark, name: settle === 12 ? `${year}년분 법인세 신고` : `${year}년 ${settle}월 결산 법인세 신고`, calendar: settle === 12 }
}

/** 그해 직원 평균을 센 명부 — 올해 명부는 지난해 인원도 같이 세어 둔다 */
function headcountFor(record: ClientOpsRecord, year: number): RosterHeadcount | null {
  const data = latestEmploymentRoster(record)?.data as { headcount?: unknown; headcountPast?: unknown } | null | undefined
  for (const v of [data?.headcountPast, data?.headcount]) {
    const h = headcountOf(v)
    if (h && h.cur.year === year) return h
  }
  return null
}

/** 이번 신고 전에 확인할 것 — 근거가 있는 것만. 없으면 items 가 비어 있다 */
export function filingCheckOf(record: ClientOpsRecord, today: string, facts: ClientFacts = clientFacts(record, new Date(`${today}T00:00:00`))): FilingCheck | null {
  const f = nextFiling(record, facts, today)
  if (!f) return null
  const { calendar, ...filing } = f
  const founded = facts.establishedAt
  // 그 해에 아직 없던 회사
  if (founded && Number(founded.slice(0, 4)) > filing.year) return { ...filing, items: [], overlap: false }
  const years = reliefYears(record, facts, today)
  const last = years.find((y) => y.year === filing.year - 1)
  // 지난해 신고서를 읽었는데 그 공제가 없었다 — 올해도 빠지기 쉽다
  const missed = (g: 'employment' | 'rnd' | 'startup') => (last && !last.groups.has(g) ? ` · ${last.year}년 신고서에는 없었어요` : '')
  // 이번 해 신고서를 벌써 받아 읽었으면 물을 것이 없다
  if (reliefYearsOf(customFactEntries(record), 'cf:').some((y) => y.year === filing.year)) return { ...filing, items: [], overlap: false }
  const items: FilingItem[] = []

  // 1. 직원 — 달력 해로 센 평균이라 12월 결산 · 개인만
  const hc = calendar ? headcountFor(record, filing.year) : null
  if (hc) {
    const asOf = `${ymText(hc.asOf)} 가입자 명부로 센 숫자`
    const p = `${hc.prev.year}년 평균 ${headText(hc.prev.total)}명`
    const c = `${hc.cur.year}년 평균 ${headText(hc.cur.total)}명`
    if (hc.cur.total > hc.prev.total) {
      const credit = rosterCredit(record, facts, hc)
      if (!last?.groups.has('employment'))
        items.push({
          id: 'staff',
          short: '직원 늘어남',
          ask: `상시근로자가 ${p}에서 ${c}으로 늘었습니다(${asOf}). 통합고용세액공제가 들어가는지`,
          inner: [credit && credit.won > 0 ? `우리가 센 통합고용세액공제 약 ${manwonText(credit.won)}` : '', hc.basis === 'current' ? '지금 직원만 있는 명부라 그만둔 사람이 있으면 줄어요' : ''].filter(Boolean).join(' · ') + missed('employment'),
        })
    } else if (hc.cur.total < hc.prev.total && years.some((y) => y.year >= filing.year - 2 && y.groups.has('employment'))) {
      const got = years.find((y) => y.year >= filing.year - 2 && y.groups.has('employment'))!
      items.push({
        id: 'staffDown',
        short: '직원 줄어듦',
        ask: `상시근로자가 ${p}에서 ${c}으로 줄었습니다(${asOf}). ${got.year}년에 받은 고용 세액공제 가운데 다시 낼 것이 있는지`,
        inner: `${got.year}년 신고서에 고용 세액공제가 있어요 — 직원이 줄면 다시 내야 할 수 있어요`,
      })
    }
  }

  // 2. 연구소 — 인정받은 해가 그 해보다 늦으면 아직 아니다
  const lab = researchLabOf(record)
  if (lab && !last?.groups.has('rnd')) {
    const since = labYearOf(lab)
    if (since === null || since <= filing.year)
      items.push({
        id: 'lab',
        short: '연구소',
        ask: `${/전담부서/.test(lab) ? '연구개발전담부서' : '기업부설연구소'}가 있습니다${since ? `(${since}년 인정)` : ''}. 연구원 인건비 같은 연구 · 인력개발비 세액공제가 들어가는지`,
        inner: [since ? '' : '언제 인정받았는지 기록에 없어요 — 인정서를 확인해 주세요', '연구개발계획서 · 보고서 · 연구노트를 갖춰 두었는지도 여쭤보세요'].filter(Boolean).join(' · ') + missed('rnd'),
      })
  }

  // 3. 창업감면 — 그해 12월 31일로 판정했을 때 안 되는 회사는 묻지 않는다
  if (founded && facts.representativeBirth && !last?.groups.has('startup')) {
    const at = new Date(`${filing.year}-12-31T00:00:00`)
    const r = clientStartupJudgement(record, facts, at)?.result ?? judge(startupFormOf(facts, undefined), at)
    if (!r.notice && r.overall !== 'bad' && r.taxRate.lastYear !== null && r.taxRate.lastYear >= filing.year)
      items.push({
        id: 'startup',
        short: '창업감면',
        ask: `${ymText(founded)}에 사업을 시작했습니다. 창업중소기업 세액감면을 받을 수 있는지, 이번 신고에 들어가는지`,
        inner: `${r.taxRate.line} · 감면 기간 ~${r.taxRate.lastYear}년분${missed('startup')}`,
      })
  }

  const has = (id: FilingItem['id']) => items.some((i) => i.id === id)
  return { ...filing, items, overlap: has('staff') && has('startup') && startupCreditOverlap(founded) === 'excluded' }
}

/** 고객에게 보낼 글 — 가운데 묶음을 세무사께 그대로 전하면 된다 */
export function filingText(record: ClientOpsRecord, check: FilingCheck, sender = '', extra = ''): string {
  const me = sender.trim()
  const personal = check.name.includes('종합소득세')
  return [
    `안녕하세요, ${customerWho(record)}.${me ? ` ${me}입니다.` : ''}`,
    `${mdText(check.date)}까지 ${check.name}가 있습니다${personal ? '(성실신고확인 대상이시면 6월 30일까지)' : ''}. 담당 세무사님께 아래 글을 그대로 전해 주시면 빠지는 것 없이 챙기시는 데 도움이 됩니다.`,
    '',
    `[세무사님께] ${(record.companyName ?? '').trim() || '저희 회사'} ${check.name} 때 확인 부탁드립니다.`,
    ...check.items.map((i, n) => `${n + 1}. ${i.ask}`),
    ...(check.overlap ? ['창업감면과 통합고용세액공제를 같은 해에 함께 받지 못한다면 어느 쪽이 나은지도 봐 주세요.'] : []),
    '',
    '적용되는지와 금액은 세무사님 판단이 기준입니다. 신고를 마치신 뒤 신고서 사본도 보내 주시면 회사 자료를 새로 맞춰 두겠습니다.',
    ...(extra.trim() ? [extra.trim()] : []),
    '감사합니다.',
  ].join('\n')
}

/** 지금 · 가장 가까운 신고 — wide 는 말로 연 것(아직 멀어도 가장 가까운 신고까지 보여 준다) */
export function filingSeason(today: string, wide = false): GreetSeason {
  const y = today.slice(0, 4)
  // 켜고 끈 것 · [이번엔 안 보내기] 는 신고 철마다 따로 — 3월 법인세에서 넘긴 것이 5월 종합소득세까지 숨기지 않게. 보낸 표시는 회사마다 row.mark
  const md = today.slice(5)
  const part = md < '04-01' ? 'a' : md < '06-01' ? 'b' : md < '09-01' ? 'c' : 'd'
  return { kind: 'tax', id: `${GREET_PREFIX}${y}-tax-${part}`, word: GREET_WORD.tax, from: `${y}-01-01`, until: `${y}-12-31`, day: `${y}-01-01`, back: '', ...(wide ? { wide: true } : {}) }
}

/** 전할 분들 — 계약 중인 고객(켠 채) → 계약이 끝난 고객 · 이야기 나눈 분(꺼 둔 채) */
export function filingRows(records: readonly ClientOpsRecord[], season: GreetSeason, today: string, sender = '', extra = '', touch?: ReadonlyMap<string, ContactTouch> | null): GreetRow[] {
  const near: { r: ClientOpsRecord; days: number }[] = []
  for (const r of records) {
    if (r.archivedAt || leftAs(r) || (season.only && season.only !== r.id)) continue
    if (!season.only && contractStageOf(r.status) === 'pre' && !talkedOn(r, touch?.get(r.id))) continue
    // 신고가 가까운 곳만 판정까지 — 오늘 화면이 날마다 부른다
    const f = nextFiling(r, { businessType: businessTypeOf(r) }, today)
    if (!f) continue
    const days = between(today, f.date)
    if (days >= FILING_LATE && (season.wide || days <= FILING_AHEAD)) near.push({ r, days })
  }
  // 말로 미리 열었을 때 — 이번 철이 아니면 가장 가까운 신고 하나만(법인 3월과 개인 5월을 섞지 않는다)
  const reach = Math.max(FILING_AHEAD, Math.min(...near.map((x) => x.days)) + 1)
  const out: GreetRow[] = []
  for (const { r, days } of near) {
    if (days > reach) continue
    const check = filingCheckOf(r, today)
    if (!check?.items.length) continue
    const stage = contractStageOf(r.status)
    out.push({
      id: r.id,
      ids: [r.id],
      name: r.companyName || '(이름 없음)',
      who: customerWho(r),
      phone: r.contactPhone ?? '',
      group: stage === 'signed' ? 'client' : 'other',
      why: [stage === 'signed' ? '' : stage === 'pre' ? '계약 전' : '계약 끝남', check.items.map((i) => i.short).join(' · '), `${Number(check.date.slice(5, 7))}/${Number(check.date.slice(8, 10))}까지`].filter(Boolean).join(' · '),
      text: filingText(r, check, sender, extra),
      sentOn: r.notices?.[check.mark] ?? '',
      mark: check.mark,
      inner: check.items.map((i) => (i.inner ? `${i.short} — ${i.inner}` : '')).filter(Boolean),
    })
  }
  return out.sort((a, b) => (a.group === b.group ? a.name.localeCompare(b.name, 'ko') : a.group === 'client' ? -1 : 1))
}
