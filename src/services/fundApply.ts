/**
 * D-1080 정책자금 신청 준비 — 맞는 자금을 찾은 다음을 잇는다.
 *
 * 공고 화면은 '신청할 곳 12' 까지 말해 주고 끝났다 — 신청하는 날 · 낼 서류 · 냈는지 · 결과는 사람이 따로 적어야 했다.
 * 지원사업 공고의 [신청 준비](D-151)와 같은 길에 올린다: 신청 건 하나 → 서류 부탁 → 신청하는 날 안내 → 냈나요 → 결과 → 들어온 돈 → 계약의 성공보수.
 *
 *  - 자금 · 기관 · 날짜는 공고 기준표 그대로(중진공 첫 신청은 회사가 있는 곳마다 다르다). 모르는 날은 비운다.
 *  - 낼 서류는 진단의 '자료 체크'(engine/documentEngine — 이 회사 조건에 맞는 것만) 가운데 발급 · 제출하는 서류만. 공고에 서류 목록이 없어 '흔히 내는 서류' 라고 말한다.
 *  - 지난번에 떨어진 같은 기관 건이 있으면 그 건에 잇는다(지난 까닭을 보며 준비 — D-641 retryOf).
 * 저장은 부르는 쪽(editClient) — 여기서는 기록만 바꾼다.
 */
import type { ApplyDoc, ClientOpsRecord, FundingApplication } from '../types/clientOps'
import { buildProfile } from '../tools/policyFunding/engine/knowledgeEngine'
import { checkDocuments } from '../tools/policyFunding/engine/documentEngine'
import { KOSME_FUNDS, KOSME_YEAR } from '../tools/policyFunding/kosme/notice2027'
import { kosmeInYear, kosmeRoundOf } from '../tools/policyFunding/kosme/judge'
import { SEMAS_FUNDS, SEMAS_YEAR } from '../tools/policyFunding/semas/notice2027'
import { semasInYear } from '../tools/policyFunding/semas/judge'
import { businessTypeOf, clientFacts } from '../tools/shared/clientPrefill'
import { withFunding, withNewFunding } from './clientOpsService'
import { FUND_ORG } from './fundDay'
import { policyInputOf } from './policyInputOf'
import { readFact } from './customerFacts'
import { vatFreeOf } from './yearDocs'

export type FundOrg = 'kosme' | 'semas'

/** 자료 체크의 이름 → 낼 서류 이름(서류함 칸과 맞춰 볼 수 있게 나눠 적는다). 여기 없는 것(기계 사진 · 광고 성과 · 신분증 …)은 목록에 넣지 않는다 */
const DOC_LABELS: readonly [RegExp, readonly string[]][] = [
  [/^사업자등록증/, ['사업자등록증']],
  [/^표준재무제표/, ['최근 3개년 재무제표']],
  [/^부가세과세표준/, ['부가세과세표준증명원']],
  [/^국세\/지방세/, ['국세 납세증명서', '지방세 납세증명서']],
  [/^4대보험 가입자/, ['4대보험 가입자 명부']],
  [/^법인등기부/, ['법인등기부등본']],
  [/^주주명부/, ['주주명부']],
  [/^사업장 임대차/, ['사업장 임대차계약서']],
  [/^사업장 등기부/, ['사업장 부동산 등기부']],
  [/^설비 견적서/, ['설비 견적서']],
  [/^기업부설연구소/, ['기업부설연구소 인정서']],
  [/^특허증/, ['특허증']],
  [/^수출실적/, ['수출실적증명원']],
]

/** 이 회사가 낼 서류 — 처음엔 모두 '아직'(서류함에 있는지는 화면이 그때그때 본다) · 맨 끝은 우리가 챙길 신청서 */
export function fundDocsOf(record: ClientOpsRecord, today: string): ApplyDoc[] {
  const { input } = policyInputOf(record, clientFacts(record, new Date(`${today}T00:00:00`)), today)
  const need = checkDocuments(buildProfile(input)).map((c) => c.label)
  const out: string[] = []
  const free = vatFreeOf(record)
  // 세운 지 얼마 안 된 회사에 '최근 3개년' 이라고 하지 않는다
  const young = Number(/^\d{4}/.exec(readFact(record, 'establishedAt')?.value ?? '')?.[0] ?? 0) >= Number(today.slice(0, 4)) - 2
  for (const [re, labels] of DOC_LABELS) {
    if (!need.some((l) => re.test(l))) continue
    // 부가세를 안 내는 곳은 과세표준증명을 뗄 수 없다 — 개인은 수입금액증명으로, 법인은 결산서로
    if (labels[0] === '부가세과세표준증명원' && free) out.push(...(businessTypeOf(record) === 'corporation' ? [] : ['면세사업자 수입금액증명']))
    else if (labels[0] === '최근 3개년 재무제표' && young) out.push('재무제표')
    else out.push(...labels)
  }
  return [...out, '신청서 · 사업계획서'].map((label) => ({ label, done: false }))
}

export interface FundPick {
  org: FundOrg
  key: string
}

/** 공고 기준표의 이름 · 날짜 — 표가 맞는 해가 아니거나 모르는 자금이면 null */
export function fundOf(pick: FundPick, address: string | undefined, today: string): { name: string; openDate: string; dueDate: string; year: number } | null {
  if (pick.org === 'kosme') {
    const fund = KOSME_FUNDS[pick.key as keyof typeof KOSME_FUNDS]
    if (!fund || !kosmeInYear(today)) return null
    const r = kosmeRoundOf(address)
    const live = !!r && today <= r.to
    return { name: fund.name, openDate: live ? r.from : '', dueDate: live ? r.to : '', year: KOSME_YEAR }
  }
  const fund = SEMAS_FUNDS[pick.key as keyof typeof SEMAS_FUNDS]
  if (!fund || !semasInYear(today)) return null
  return { name: fund.name, openDate: fund.opensOn && today <= fund.opensOn ? fund.opensOn : '', dueDate: '', year: SEMAS_YEAR }
}

const ORG_WORD: Readonly<Record<FundOrg, RegExp>> = {
  kosme: /중진공|중소벤처기업진흥|중소기업진흥공단/,
  semas: /소진공|소상공인\s*시장\s*진흥|소상공인\s*정책자금|성장촉진자금|신용취약|재도전특별/,
}
/** 그 기관의 건인가 — 공고에서 만든 것은 적힌 대로, 손으로 적은 것은 이름으로 */
export const isFundOrg = (a: FundingApplication, org: FundOrg): boolean => (a.fund ? a.fund.org === org : !a.noticeId && !a.docs && ORG_WORD[org].test(`${a.programName} ${a.institution}`))
const running = (a: FundingApplication): boolean => a.status === 'watching' || a.status === 'preparing' || a.status === 'submitted' || a.status === 'reviewing'

/** 이 기관에 지금 진행 중인 건(손으로 적은 건도) — 없으면 null */
export const runningFund = (record: Pick<ClientOpsRecord, 'fundingApplications'>, org: FundOrg): FundingApplication | null => record.fundingApplications.find((a) => isFundOrg(a, org) && running(a)) ?? null

/**
 * 신청 준비를 건다 — 같은 기관에 진행 중인 건이 있으면 새로 만들지 않는다(손으로 적어 둔 준비 전 건이면 자금 · 날짜 · 서류만 붙인다).
 * 적어 둔 마감은 덮지 않는다.
 */
export function withFundApplication(record: ClientOpsRecord, pick: FundPick, today: string): { record: ClientOpsRecord; app: FundingApplication; created: boolean } | null {
  const facts = clientFacts(record, new Date(`${today}T00:00:00`))
  const fund = fundOf(pick, facts.address, today)
  if (!fund) return null
  const org = FUND_ORG[pick.org]
  const extra: Partial<FundingApplication> = { fund: { org: pick.org, key: pick.key, year: fund.year }, ...(fund.openDate ? { applyOpenDate: fund.openDate } : {}) }
  const now = runningFund(record, pick.org)
  if (now) {
    if (now.fund || now.status === 'submitted' || now.status === 'reviewing') return { record, app: now, created: false }
    const next = withFunding(record, now.id, { ...extra, docs: fundDocsOf(record, today), status: 'preparing', ...(now.applyDueDate ? {} : { applyDueDate: fund.dueDate }) })
    return { record: next, app: next.fundingApplications.find((a) => a.id === now.id) ?? now, created: false }
  }
  const last = record.fundingApplications
    .filter((a) => isFundOrg(a, pick.org) && a.status === 'rejected')
    .sort((a, b) => String(b.resultAt ?? b.updatedAt).localeCompare(String(a.resultAt ?? a.updatedAt)))[0]
  const name = fund.name.replace(/\(일반\)$/, '')
  const programName = name.startsWith(org.pre) ? name : `${org.pre} ${name}`
  const made = withNewFunding(record, { programName, institution: org.name, status: 'preparing', applyDueDate: fund.dueDate })
  const [first, ...rest] = made.fundingApplications
  const app: FundingApplication = { ...first, ...extra, docs: fundDocsOf(record, today), ...(last ? { retryOf: last.id } : {}) }
  const activity = made.activity.map((x, i) => (i === 0 && x.kind === 'funding_added' ? { ...x, text: `정책자금 신청 준비 — ${programName}` } : x))
  return { record: { ...made, fundingApplications: [app, ...rest], activity }, app, created: true }
}

/** [되돌리기] — 방금 만든 건만, 아직 아무것도 하지 않았을 때(준비 중 · 체크 0) */
export function withoutFundApplication(record: ClientOpsRecord, appId: string): ClientOpsRecord {
  const app = record.fundingApplications.find((a) => a.id === appId)
  if (!app?.fund || app.status !== 'preparing' || app.docs?.some((d) => d.done)) return record
  return {
    ...record,
    fundingApplications: record.fundingApplications.filter((a) => a.id !== appId),
    activity: record.activity.filter((x) => !(x.kind === 'funding_added' && x.text === `정책자금 신청 준비 — ${app.programName}`)),
  }
}
