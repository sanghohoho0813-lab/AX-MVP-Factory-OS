/**
 * D-1099 함께한 결과 — 지금까지 고객과 이룬 것을 업체 기록에서 세어 제안서 · 내 소개에 넣는다.
 *
 * 처음 만난 대표님이 가장 먼저 묻는 말이 '그래서 누구를 도와 봤어요?' 인데, 예전에는 컨설턴트가 기억으로 숫자를 적었다.
 * 여기서는 기록에 있는 것만 센다(지어낸 숫자 0):
 *   - 정부 지원사업 선정 — 신청 건이 '선정' 인 것(회사 수 · 건수)
 *   - 정책자금 · 보증 — 실제 입금액을 적은 것만(승인만 된 것은 세지 않는다)
 *   - 고용지원금 — 고용지원금 모듈에서 [수령 확인] 한 회차가 있는 회사(예상액 0 · 직원 이름 0 · D-1102)
 *   - 마친 일 — 업무 탭에서 '완료' 로 둔 일(벤처인증 · 연구소 …)
 *   - 받은 지원금 · 자금의 합 — 세 회사가 넘을 때만(두 곳의 합은 한 곳을 짐작하게 한다)
 *   - 비슷한 회사 — 업종 · 맡길 일이 같은 곳. 시 · 도 · 업종 · 규모대까지만(회사 · 사람 이름 · 사업 이름 · 해는 쓰지 않는다 — 선정된 회사 명단은 공개되는 일이 많아 짐작된다)
 * 성공률은 세지 않는다 — 심사하는 일의 가능성을 말하는 것으로 읽힌다. 보관한 업체 · 제안을 받는 그 업체 자신은 뺀다.
 * 글에 넣을지는 사람이 고른다(처음엔 모두 꺼져 있다). 고른 것은 열쇠만 기억하고 볼 때마다 지금 기록으로 다시 센다.
 */
import { serviceStateOf, type ClientOpsRecord, type ServiceKey } from '../types/clientOps'
import { serviceCallName } from '../content/clientOpsCatalog'
import { wonShortText } from './feeAsk'
import { isLoanApp } from './grants/afterShape'
import { depositsOf } from './grants/deposits'
import { isHireSubsidy, sameSubsidy, type SubsidyBook } from './subsidyIncome'
import { buildNameIndex, findClientNames, industryOf, regionOf, sizeBand } from './marketing/clientCase'

/** 제안서에 넣는 줄 */
export const RESULTS_MAX = 5
/** 돈의 합은 이만큼 넘는 회사가 있을 때만 */
const MONEY_MIN = 3
const CASES_MAX = 4

export interface TrackItem {
  /** 'grant' · 'loan' · 'subsidy' · 'money' · 'work:벤처인증' · 'case:<업체 id>' */
  key: string
  text: string
  /** 이 화면에만 보이는 말(비슷한 회사의 업체 이름) */
  only?: string
}

const DAY = /^\d{4}-\d{2}-\d{2}/
const squash = (v: string) => v.replace(/[\s·/,()]+/g, '')

/** 업무 이름이 말하는 것 — 같은 일을 '고용지원금 1곳, 고용지원금 2곳' 처럼 두 줄로 세지 않게 */
const LOAN_WORK = /정책자금|보증|융자/
const HIRE_WORK = /고용\s*(?:지원금|장려금)/

interface Done {
  grants: number
  loan: boolean
  subsidy: boolean
  money: number
  works: string[]
}

/** 한 업체와 이룬 것 */
function doneOf(r: ClientOpsRecord, book?: Pick<SubsidyBook, 'paid'>): Done {
  const apps = (r.fundingApplications ?? []).filter((a) => a.status === 'selected')
  // 고용지원금을 신청 건으로 적어 둔 것은 '정부 지원사업 선정' 이 아니라 고용지원금으로
  const won = apps.filter((a) => isLoanApp(a) === false && !isHireSubsidy(a.programName))
  const paid = apps.map((a) => depositsOf(a).reduce((s, d) => s + d.amount, 0))
  let loan = apps.some((a, i) => isLoanApp(a) === true && paid[i] > 0)
  // 받은 고용지원금 — 같은 이름의 입금을 신청 건으로도 적어 두었으면 그쪽 돈만(두 번 세지 않는다)
  const paidApps = apps.filter((_, i) => paid[i] > 0).map((a) => a.programName)
  const extra = (book?.paid ?? []).filter((p) => !paidApps.some((n) => sameSubsidy(n, p.programName))).reduce((s, p) => s + p.amount, 0)
  let subsidy = (book?.paid.length ?? 0) > 0 || apps.some((a, i) => isHireSubsidy(a.programName) && paid[i] > 0)
  const works: string[] = []
  for (const k of Object.keys(r.services ?? {}) as ServiceKey[]) {
    const st = serviceStateOf(r.services, k)
    if (st.status !== 'done') continue
    const name = serviceCallName(k).trim()
    if (!name || works.includes(name)) continue
    // 같은 일을 두 줄로 세지 않는다 — 신청 건으로 센 지원사업 · 자금과 고용지원금은 마친 업무도 그 줄에
    if (won.length && /지원\s*사업/.test(name)) continue
    if (HIRE_WORK.test(name)) subsidy = true
    else if (LOAN_WORK.test(name)) loan = true
    else works.push(name)
  }
  return { grants: won.length, loan, subsidy, money: paid.reduce((s, n) => s + n, 0) + extra, works }
}

const live = (records: readonly ClientOpsRecord[], except?: string) => records.filter((r) => !r.archivedAt && r.id !== except)

const listWork = (d: Done): string[] => [...(d.grants ? ['정부 지원사업 선정'] : []), ...(d.loan ? ['정책자금 · 보증'] : []), ...(d.subsidy ? ['고용지원금'] : []), ...d.works]

/** 고를 수 있는 것 — 큰 것부터. for 를 넘기면 그 업체와 비슷한 회사도(맡길 일 · 업종) */
export function trackItems(records: readonly ClientOpsRecord[], o: { for?: Pick<ClientOpsRecord, 'id' | 'industry' | 'businessCategory' | 'businessItem' | 'businessAddress'>; works?: readonly string[]; /** 이미 고른 것 — 다른 회사가 늘어 차례가 밀려도 목록에 둔다(말없이 종이에서 빠지지 않게) */ keep?: readonly string[]; /** 업체마다 받은 고용지원금(subsidyIncome) — 그 모듈이 열린 계정만 */ subsidy?: ReadonlyMap<string, Pick<SubsidyBook, 'paid'>> } = {}): TrackItem[] {
  const keep = new Set(o.keep ?? [])
  const rows = live(records, o.for?.id).map((r) => ({ r, d: doneOf(r, o.subsidy?.get(r.id)) }))
  const out: TrackItem[] = []
  const grant = rows.filter((x) => x.d.grants > 0)
  if (grant.length) {
    const n = grant.reduce((s, x) => s + x.d.grants, 0)
    out.push({ key: 'grant', text: `정부 지원사업 선정 — 함께한 회사 ${grant.length}곳${n > grant.length ? ` · ${n}건` : ''}` })
  }
  const loan = rows.filter((x) => x.d.loan)
  if (loan.length) out.push({ key: 'loan', text: `정책자금 · 보증 — 함께한 회사 ${loan.length}곳` })
  const hired = rows.filter((x) => x.d.subsidy)
  if (hired.length) out.push({ key: 'subsidy', text: `고용지원금 — 함께한 회사 ${hired.length}곳` })
  const paid = rows.filter((x) => x.d.money > 0)
  if (paid.length >= MONEY_MIN) out.push({ key: 'money', text: `함께한 회사 ${paid.length}곳이 받은 지원금 · 자금을 더하면 ${wonShortText(paid.reduce((s, x) => s + x.d.money, 0))}` })
  const names = new Map<string, number>()
  // 일 이름에 고객 이름을 넣어 만든 항목('한솔테크 홈페이지')은 다른 고객에게 보이지 않는다
  const index = buildNameIndex(records)
  for (const x of rows) x.d.works = x.d.works.filter((w) => findClientNames(w, index).length === 0)
  for (const x of rows) for (const w of x.d.works) names.set(w, (names.get(w) ?? 0) + 1)
  const want = (o.works ?? []).map(squash).filter(Boolean)
  const fits = (w: string) => want.some((x) => x.includes(squash(w)) || squash(w).includes(x))
  for (const [name, n] of [...names].sort((a, b) => Number(fits(b[0])) - Number(fits(a[0])) || b[1] - a[1] || a[0].localeCompare(b[0], 'ko')).filter(([name], i) => i < 6 || keep.has(`work:${name}`))) out.push({ key: `work:${name}`, text: `${name} — 함께한 회사 ${n}곳` })

  if (o.for) {
    const mine = squash(industryOf(o.for))
    const near = rows
      .map(({ r, d }) => {
        const ind = squash(industryOf(r))
        const same = !!mine && !!ind && (mine.includes(ind) || ind.includes(mine))
        const work = listWork(d).some(fits)
        return { r, d, ind: industryOf(r), score: (same ? 2 : 0) + (work ? 2 : 0) + (regionOf(r.businessAddress) && regionOf(r.businessAddress) === regionOf(o.for?.businessAddress ?? '') ? 1 : 0) }
      })
      .filter((x) => (x.score >= 2 || keep.has(`case:${x.r.id}`)) && x.ind && listWork(x.d).length > 0)
      .sort((a, b) => b.score - a.score || listWork(b.d).length - listWork(a.d).length)
      .filter((x, i) => i < CASES_MAX || keep.has(`case:${x.r.id}`))
    for (const { r, d, ind } of near) {
      const size = sizeBand(r.employeeCount)
      out.push({ key: `case:${r.id}`, text: `${[regionOf(r.businessAddress), ind].filter(Boolean).join(' ')} 회사${size ? `(${size})` : ''} — ${listWork(d).slice(0, 3).join(' · ')}`, only: r.companyName || '이름 없는 업체' })
    }
  }
  return out
}

/** 고른 것만 지금 기록으로 — 그 사이 되돌렸거나 없어진 것은 빠진다. 고른 차례 그대로 */
export function pickTrack(items: readonly TrackItem[], keys: readonly string[] | undefined): TrackItem[] {
  const by = new Map(items.map((x) => [x.key, x]))
  // 예전에 고른 'work:고용지원금 · work:정책자금' 은 지금 한 줄로 합친 그 줄이다
  const now = (k: string) => (by.has(k) || !k.startsWith('work:') ? k : HIRE_WORK.test(k) ? 'subsidy' : LOAN_WORK.test(k) ? 'loan' : k)
  return [...new Set((keys ?? []).map(now))].flatMap((k) => by.get(k) ?? []).slice(0, RESULTS_MAX)
}

/** 내 정보 '확인된 사실' 에 넣을 한 줄 — 비슷한 회사 · 돈의 합은 빼고 · 오늘 기준 */
export function trackFactLine(records: readonly ClientOpsRecord[], today: string, subsidy?: ReadonlyMap<string, Pick<SubsidyBook, 'paid'>>): string {
  const list = trackItems(records, { subsidy }).filter((x) => x.key !== 'money')
  if (!list.length || !DAY.test(today)) return ''
  return `${Number(today.slice(0, 4))}년 ${Number(today.slice(5, 7))}월까지 기록 기준 — ${list.map((x) => x.text.replace(' — 함께한 회사 ', ' ').replace(/^함께한 회사 /, '')).join(', ')}`
}

/** 적어 둔 사실에 이 줄을 넣기 — 예전에 넣은 줄이 있으면 그 줄만 바꾼다 */
export function withTrackFact(facts: string, line: string): string {
  const keep = facts.split('\n').filter((l) => !/^\d{4}년 \d{1,2}월까지 기록 기준 — /.test(l.trim()))
  return [...keep, line].join('\n').replace(/^\n+/, '').trim()
}
