/**
 * 지원사업 신청 준비 (D-151).
 *
 * 공고 → 맞는 업체 → 알림까지 하던 것을 그다음 단계까지 잇는다.
 *  - 공고에서 [신청 준비] 를 누르면 그 업체의 '자금 · 지원사업 신청 건'(fundingApplications)이 하나 생긴다.
 *    마감일 · 마감 시각 · 공고 링크 · 낼 서류 목록이 함께 들어간다. 같은 공고는 두 번 생기지 않는다.
 *  - 낼 서류는 공고 글의 '제출서류' 를 읽고, 없으면 지원사업에 흔히 내는 서류(기본 목록)를 쓴다.
 *  - 서류마다 서류함과 맞춰 본다 — **마감일 기준**으로. 지금은 쓸 수 있어도 마감 전에 유효기간이 끝나면
 *    '마감 전에 만료 — 다시 발급' 으로 알린다(납세증명서처럼 한 달짜리).
 *  - 서류함에 없는 서류(신청서 · 사업계획서)는 손으로 '준비됨' 표시를 한다.
 *  - 모자란 서류만 골라 고객에게 보낼 카톡 문구를 만든다.
 *
 * 규칙 계산이다 — 외부 호출 · LLM 0. 서류 파일을 열지 않고 서류함 기록(받음 · 발급일 · 유효기간)만 본다.
 */

import { keptOf } from '../feeRefund'
import { feeFamily } from '../feeParts'
import type { ApplyDoc, ClientOpsRecord, DocumentKey, FundingApplication } from '../../types/clientOps'
import { fundDayShort, fundSayName } from '../fundDay'
import { isGrantApp, isGrantBookmark } from '../../types/clientOps'
import { allDocumentMetas } from '../clientOpsDocuments'
import { daysLeftFrom, documentStatus } from '../clientOpsAlerts'
import { withFee, withFunding, withNewFee, withNewFunding, withoutFunding } from '../clientOpsService'
import { withActivity } from '../clientOpsActivity'
import type { GrantNotice } from './grantMatch'
import { nowDate, todayLocalDate } from '../../lib/appClock'
import { rejectedTwinOf, sameProgramAcrossYears } from './grantRetry'
import { customerWho, type WhoRecord } from '../customerWho'
import { sayName } from '../sayName'
import { addDaysLocal } from '../clientOpsNextAction'
import { awaitedNames } from '../docRequests'

/** 공고 글에 제출서류가 없을 때 — 정부 지원사업에 흔히 내는 것 */
export const DEFAULT_APPLY_DOCS: readonly string[] = [
  '사업자등록증',
  '중소기업 확인서',
  '최근 3개년 재무제표',
  '4대보험 가입자 명부',
  '국세 납세증명서',
  '지방세 납세증명서',
  '신청서 · 사업계획서',
]

/**
 * 서류 이름 → 같은 서류로 보는 이름들. 위에서부터 먼저 맞는 것을 쓴다(더 좁은 이름을 위에).
 * 서류함 칸 이름(사업자등록증 · 법인등기부등본 …)과 공고 글의 이름(등기사항전부증명서 …)을 한 이름으로 모은다.
 */
const SAME_DOC: ReadonlyArray<{ name: string; alias: readonly string[] }> = [
  { name: '지방세납세증명서', alias: ['지방세납세증명', '지방세완납증명'] },
  // D-152: '4대보험료 완납증명서' · '건강보험료 완납증명서' 가 국세로 묶이던 것 — 보험료 · 연금 완납은 국세가 아니다
  { name: '4대보험완납증명서', alias: ['4대보험완납', '4대보험료완납', '4대사회보험완납', '사회보험료완납'] },
  { name: '국세납세증명서', alias: ['국세납세증명', '국세완납증명', '납세증명서'] },
  { name: '4대보험가입자명부', alias: ['가입자명부', '피보험자명부', '사업장가입자'] },
  { name: '건강보험득실확인서', alias: ['득실확인'] },
  { name: '법인등기부등본', alias: ['등기부등본', '등기사항전부증명', '법인등기'] },
  { name: '법인인감증명서', alias: ['법인인감'] },
  { name: '중소기업확인서', alias: ['중소기업확인', '소상공인확인', '중소기업(소상공인)확인'] },
  { name: '벤처기업확인서', alias: ['벤처기업확인', '벤처확인'] },
  { name: '기업부설연구소인정서', alias: ['연구소인정', '연구개발전담부서'] },
  { name: '재무제표', alias: ['재무제표', '재무제표증명'] },
  // D-1080 '표준' 은 squash 가 뗀다 — 지방세 '세목별 과세증명서' 와 섞이지 않게 부가세만
  { name: '부가세과세표준증명', alias: ['부가세과세증명', '부가가치세과세증명'] },
  { name: '사업자등록증', alias: ['사업자등록증'] },
  { name: '대표자신분증', alias: ['신분증'] },
  { name: '주주명부', alias: ['주주명부'] },
  { name: '정관', alias: ['정관'] },
  { name: '통장사본', alias: ['통장사본'] },
  { name: '특허증', alias: ['특허증', '특허등록'] },
]

const squash = (s: string) =>
  s
    .replace(/\s*\(\d+\)$/, '') // 서류함의 '(2)' 칸
    .replace(/\((?:최근|직전)[^)]*\)/g, '')
    .replace(/최근\s*\d\s*개?년?|직전\s*\d\s*개?년?|\d\s*개년/g, '')
    .replace(/사본|원본|각?\s*\d\s*부(?![가-힣])/g, '')
    .replace(/표준/g, '')
    .replace(/[\s·ㆍ,()]/g, '')

/** 서류 이름을 비교용 한 이름으로 — 모르는 서류는 글자 그대로(띄어쓰기 · 꼬리 뗀 것) */
export function docIdentity(label: string): string {
  const s = squash(label)
  // 아무 말 없는 '완납증명서' 만 국세로 — '건강보험료 완납증명서' 같은 것은 따로
  if (s === '완납증명서' || s === '국세완납증명서') return '국세납세증명서'
  for (const d of SAME_DOC) if (d.alias.some((a) => s.includes(a.replace(/[\s()]/g, '')))) return d.name
  return s
}

export type ApplyDocState =
  /** 서류함에 있고 마감 날까지 쓸 수 있다 */
  | 'ok'
  /** 서류함에 있지만 마감 전에 유효기간이 끝난다 */
  | 'expires_before_due'
  /** 서류함에 있지만 이미 만료 */
  | 'expired'
  /** 서류함에 없다 */
  | 'missing'
  /** 서류함에 없는 종류 — 손으로 '준비됨' 표시 */
  | 'manual_done'
  | 'manual_todo'

export interface ApplyDocView {
  label: string
  state: ApplyDocState
  /** 서류함에서 찾은 칸 */
  docKey: DocumentKey | null
  docLabel: string
  /** 만료일(있을 때) */
  expiresOn: string | null
  /** 사람 말 한 줄 */
  note: string
}

/** 서류함에 칸이 있는 종류인지 — 없는 종류(신청서 · 사업계획서)는 손으로 챙긴다 */
function shelfMatch(record: ClientOpsRecord, label: string, today: string) {
  const want = docIdentity(label)
  const metas = allDocumentMetas(record).filter((m) => m.needsFile !== false && docIdentity(m.label) === want)
  if (metas.length === 0) return null
  // 같은 종류 칸이 여럿('(2)')이면 가장 오래 쓸 수 있는 것
  const views = metas.map((m) => ({ meta: m, view: documentStatus(m.key, record.documents[m.key] ?? emptyState(), today, m) }))
  views.sort((a, b) => rank(b.view) - rank(a.view))
  return views[0]
}

/** 'YYYY-MM-DD' → '4/5' (해가 다르면 '2025. 4/5') */
const md = (iso: string | null) => {
  if (!iso) return ''
  const [y, m, d] = iso.split('-').map(Number)
  return `${y !== nowDate().getFullYear() ? `${y}. ` : ''}${m}/${d}`
}

const emptyState = () => ({ received: false, issuedAt: '', fileName: '', fileSize: 0, storagePath: '', note: '', updatedAt: null })
const rank = (v: { usable: boolean; received: boolean; expiresOn: string | null }) =>
  (v.usable ? 4 : v.received ? 2 : 0) + (v.usable && v.expiresOn === null ? 1 : 0) + (v.expiresOn ? Number(v.expiresOn.replace(/-/g, '')) / 1e9 : 0)

/** 늘 서류함에 칸이 있는 종류 — 업체 서류함에 그 칸이 아직 없어도 '없음' 으로 본다(손으로 체크하지 않는다) */
const SHELF_KINDS = new Set(SAME_DOC.map((d) => d.name))

/** 낼 서류 하나하나를 마감일 기준으로 본다 */
export function applyDocViews(record: ClientOpsRecord, app: Pick<FundingApplication, 'docs' | 'applyDueDate' | 'applyOpenDate' | 'fund'>, today: string): ApplyDocView[] {
  // D-1080 여는 날만 있는 정책자금은 그날까지 쓸 수 있어야 한다
  const due = app.applyDueDate && app.applyDueDate >= today ? app.applyDueDate : app.applyOpenDate && app.applyOpenDate >= today ? app.applyOpenDate : today
  return (app.docs ?? []).map((d) => {
    const hit = shelfMatch(record, d.label, today)
    // D-152: 서류함에 올리지 않고 카톡 · 메일로 받은 것 — 손으로 '받았어요' 표시하면 준비된 것으로 센다
    const outside = { label: d.label, state: 'manual_done' as const, docKey: null, docLabel: '', expiresOn: null, note: '받았다고 표시함(서류함에는 없음)' }
    if (!hit) {
      // D-1080 정책자금에 내는 것(임대차계약서 · 견적서 …)은 모두 고객에게 받는다 — 우리가 챙길 것은 신청서뿐
      if (SHELF_KINDS.has(docIdentity(d.label)) || (app.fund && !/신청서|계획서/.test(d.label))) {
        return d.done ? outside : { label: d.label, state: 'missing', docKey: null, docLabel: '', expiresOn: null, note: '서류함에 없음' }
      }
      return d.done
        ? { label: d.label, state: 'manual_done', docKey: null, docLabel: '', expiresOn: null, note: '준비됨' }
        : { label: d.label, state: 'manual_todo', docKey: null, docLabel: '', expiresOn: null, note: '아직 준비 안 됨' }
    }
    const { meta, view } = hit
    const base = { label: d.label, docKey: meta.key, docLabel: meta.label, expiresOn: view.expiresOn }
    if (!view.received) return d.done ? outside : { ...base, state: 'missing', note: '서류함에 없음' }
    if (view.expired) return { ...base, state: 'expired', note: `${md(view.expiresOn)} 만료 — 새로 발급` }
    if (view.expiresOn && view.expiresOn < due) return { ...base, state: 'expires_before_due', note: `마감 전 ${md(view.expiresOn)}에 만료 — 마감 가까이 다시 발급` }
    return { ...base, state: 'ok', note: view.expiresOn ? `${md(view.expiresOn)}까지 쓸 수 있음` : '있음' }
  })
}

export interface ApplyReadiness {
  views: ApplyDocView[]
  ready: number
  total: number
  /** 고객에게 받아야 하거나 다시 발급할 것 */
  needFromClient: ApplyDocView[]
  /** 우리가 챙길 것(신청서 · 사업계획서 …) */
  needFromUs: ApplyDocView[]
  daysLeft: number | null
}

export function applyReadiness(record: ClientOpsRecord, app: FundingApplication, today: string): ApplyReadiness {
  const views = applyDocViews(record, app, today)
  const ready = views.filter((v) => v.state === 'ok' || v.state === 'manual_done').length
  return {
    views,
    ready,
    total: views.length,
    needFromClient: views.filter((v) => v.state === 'missing' || v.state === 'expired' || v.state === 'expires_before_due'),
    needFromUs: views.filter((v) => v.state === 'manual_todo'),
    daysLeft: app.applyDueDate ? daysLeftFrom(today, app.applyDueDate) : null,
  }
}

/** 공고의 낼 서류 — 공고 글에서 읽은 것, 없으면 기본 목록. 신청서 · 사업계획서는 늘 넣는다 */
export function applyDocsFor(notice: Pick<GrantNotice, 'documents'>): ApplyDoc[] {
  const list = notice.documents?.length ? [...notice.documents] : [...DEFAULT_APPLY_DOCS]
  if (!list.some((l) => /신청서|사업\s*계획서/.test(l))) list.push('신청서 · 사업계획서')
  const seen = new Set<string>()
  const out: ApplyDoc[] = []
  for (const label of list) {
    const id = docIdentity(label)
    if (seen.has(id)) continue
    seen.add(id)
    out.push({ label, done: false })
  }
  return out
}

/** D-1092 접수가 열리기 전에 준비를 시작한 건 — 아직 진짜 공고에 이어지지 않았다 */
export const isSeasonApp = (a: Pick<FundingApplication, 'noticeId' | 'status'>): boolean => !!a.noticeId?.startsWith('season:') && (a.status === 'watching' || a.status === 'preparing')

/**
 * 한 공고에 갈래가 둘이고 마감이 서로 다른 사업 — 진짜 공고에 이어도 갈래 이름 · 마감은 그대로 두고, 한 갈래를 준비해도 다른 갈래는 따로 준비한다.
 * (중소벤처기업부 공고 제2026-699호 — 기술이전 · 구매연계 2월 1일 / 상생협력 2월 15일)
 */
export const isTwoTrack = (name: string): boolean => /^개방협력형\s*기술개발\s*\(/.test(name.trim())
/** 같은 공고의 다른 갈래인가 */
export const otherTrack = (a: string, b: string): boolean => isTwoTrack(a) && isTwoTrack(b) && !sameProgram(a, b)

const sameProgram = (a: string, b: string) => a.replace(/[\s[\]()·]/g, '') === b.replace(/[\s[\]()·]/g, '')

/**
 * 이 업체가 이 공고로 진행 중인 건. 끝난 건(탈락 · 포기)은 보지 않는다 — 같은 이름의 작년 탈락 건에 붙어
 * '이미 신청 준비 중' 이라고 하고 아무 데도 안 보이던 것(D-152). 이름으로 찾는 것은 서류 준비 중인 건만.
 */
export function applicationFor(record: Pick<ClientOpsRecord, 'fundingApplications'>, notice: Pick<GrantNotice, 'id' | 'title' | 'realId'>): FundingApplication | null {
  const live = (a: FundingApplication) => a.status !== 'rejected' && a.status !== 'given_up'
  return (
    record.fundingApplications.find((a) => a.noticeId === notice.id && live(a)) ??
    (notice.realId ? record.fundingApplications.find((a) => a.noticeId === notice.realId && live(a) && !otherTrack(a.programName, notice.title)) : undefined) ??
    record.fundingApplications.find((a) => !a.noticeId && (a.status === 'watching' || a.status === 'preparing') && sameProgram(a.programName, notice.title)) ??
    // D-1092 공고가 나오기 전에 미리 준비하던 건 — 진짜 공고가 올라오면 그 건에 잇는다(두 건이 되지 않게)
    (notice.id.startsWith('season:')
      ? // 공고 목록에서 먼저 시작한 건이면 '곧 열리는 사업' 에서도 그 건으로
        record.fundingApplications.find((a) => live(a) && sameProgram(a.programName, notice.title))
      : record.fundingApplications.find((a) => isSeasonApp(a) && sameProgramAcrossYears(a.programName.replace(/\([^)]*\)/g, ''), notice.title))) ??
    null
  )
}

/**
 * 공고로 신청 준비를 건다. 이미 있으면 그대로(두 번 만들지 않는다) — 예전에 손으로 적은 같은 이름 건이면 공고 정보만 붙인다.
 */
export function withGrantApplication(
  record: ClientOpsRecord,
  notice: GrantNotice,
  /** 이을 신청 건을 사람이 골랐을 때 — 이름이 비슷한 다른 건에 붙지 않게 */
  appId?: string,
): { record: ClientOpsRecord; app: FundingApplication; created: boolean } {
  const due = notice.deadlineKind !== 'always' ? notice.applyEnd : ''
  const extra: Partial<FundingApplication> = {
    // D-1092 '미리 준비할 사업' 의 진짜 공고가 이미 있으면 그 공고로
    noticeId: notice.realId || notice.id,
    ...(notice.url ? { noticeUrl: notice.url } : {}),
    ...(notice.applyEndTime ? { applyDueTime: notice.applyEndTime } : {}),
    // D-1092 아직 접수 전이면 여는 날도 — 일정에 '신청 시작' 으로
    ...(notice.applyStart > todayLocalDate() ? { applyOpenDate: notice.applyStart } : {}),
  }
  const existing = (appId ? record.fundingApplications.find((a) => a.id === appId) : undefined) ?? applicationFor(record, notice)
  const track = existing !== null && isTwoTrack(existing.programName) && !notice.id.startsWith('season:')
  // D-641 작년에 떨어진 같은 사업이면 그 건에 잇는다(지난 까닭 · '이번엔 이것부터' 를 신청 건에서 보게)
  const twin = rejectedTwinOf(record, notice)
  if (existing) {
    if ((existing.noticeId === notice.id || existing.noticeId === notice.realId) && existing.docs) return { record, app: existing, created: false }
    // 공고에 마감이 있으면 공고 마감으로(손으로 적은 옛 날짜보다 공고가 맞다). D-156: '도전해 볼 만함' 으로 체크해 둔 건이면 신청 준비로 올린다
    const patch: Partial<FundingApplication> = {
      ...extra,
      ...(existing.docs ? {} : { docs: applyDocsFor(notice) }),
      // D-1092 미리 준비하던 건 — 진짜 공고의 이름으로 · 공고에 여는 날이 없으면 예전 계획의 여는 날을 지운다
      ...(isSeasonApp(existing) && (notice.realId || !notice.id.startsWith('season:')) ? { ...(track ? {} : { programName: notice.title }), ...(notice.applyStart > todayLocalDate() ? {} : { applyOpenDate: undefined }) } : {}),
      // 갈래마다 마감이 다른 공고 — 그 갈래의 날짜를 이미 알면 그대로
      ...(due && !(track && existing.applyDueDate) ? { applyDueDate: due } : {}),
      ...(existing.status === 'watching' ? { status: 'preparing' as const } : {}),
      ...(twin && !existing.retryOf && twin.id !== existing.id ? { retryOf: twin.id } : {}),
    }
    const next = withFunding(record, existing.id, patch)
    return { record: next, app: next.fundingApplications.find((a) => a.id === existing.id) ?? existing, created: false }
  }
  const made = withNewFunding(record, {
    programName: notice.title,
    institution: notice.agency || notice.operator,
    status: 'preparing',
    applyDueDate: due,
  })
  const [first, ...rest] = made.fundingApplications
  const app: FundingApplication = { ...first, ...extra, docs: applyDocsFor(notice), ...(twin ? { retryOf: twin.id } : {}) }
  const activity = made.activity.map((x, i) => (i === 0 && x.kind === 'funding_added' ? { ...x, text: `지원사업 신청 준비 — ${notice.title}` } : x))
  return { record: { ...made, fundingApplications: [app, ...rest], activity }, app, created: true }
}

/**
 * D-156: '도전해 볼 만함' — 맞는 공고를 모두 알림으로 띄우지 않고, 대표가 직접 고른 공고만 챙긴다.
 * 업체의 자금 · 지원사업 건(지켜보는 중)으로 남겨 마감이 일정 · 오늘 · 지금 챙길 것에 뜬다. 낼 서류는 [신청 준비] 때 만든다.
 * 이미 이 공고로 건이 있으면(신청 준비 · 접수 …) 그대로 둔다.
 */
export function withGrantChallenge(record: ClientOpsRecord, notice: GrantNotice): { record: ClientOpsRecord; app: FundingApplication; created: boolean } {
  const existing = applicationFor(record, notice)
  if (existing) return { record, app: existing, created: false }
  const made = withNewFunding(record, {
    programName: notice.title,
    institution: notice.agency || notice.operator,
    status: 'watching',
    applyDueDate: notice.deadlineKind !== 'always' ? notice.applyEnd : '',
  })
  const [first, ...rest] = made.fundingApplications
  const twin = rejectedTwinOf(record, notice)
  const app: FundingApplication = {
    ...first,
    // D-1092 '미리 준비할 사업' 의 진짜 공고가 이미 있으면 그 공고로
    noticeId: notice.realId || notice.id,
    ...(notice.url ? { noticeUrl: notice.url } : {}),
    ...(notice.applyEndTime ? { applyDueTime: notice.applyEndTime } : {}),
    ...(notice.applyStart > todayLocalDate() ? { applyOpenDate: notice.applyStart } : {}),
    ...(twin ? { retryOf: twin.id } : {}),
  }
  const activity = made.activity.map((x, i) => (i === 0 && x.kind === 'funding_added' ? { ...x, text: `지원사업 ${twin ? '다시 도전' : '도전'} 체크 — ${notice.title}` } : x))
  return { record: { ...made, fundingApplications: [app, ...rest], activity }, app, created: true }
}

/** 체크 풀기 — 아직 '지켜보는 중' 이고 낼 서류를 만들지 않은 건만 지운다(신청 준비 뒤로는 신청 탭에서) */
export function withoutGrantChallenge(record: ClientOpsRecord, notice: Pick<GrantNotice, 'id' | 'title' | 'realId'>): ClientOpsRecord {
  const app = applicationFor(record, notice)
  // 공고에서 체크한 건만 — 손으로 적은 같은 이름 건(공고 없음)은 지우지 않는다
  if (!app || !isGrantBookmark(app) || (app.noticeId !== notice.id && app.noticeId !== notice.realId)) return record
  return withActivity(withoutFunding(record, app.id), 'funding_status', `지원사업 도전 체크 풀기 — ${app.programName}`)
}

/** 서류함에 없는 서류(신청서 …)를 '준비됨' 으로 · 되돌리기 */
export function withApplyDocDone(record: ClientOpsRecord, appId: string, label: string, done: boolean): ClientOpsRecord {
  const app = record.fundingApplications.find((a) => a.id === appId)
  if (!app?.docs) return record
  return withFunding(record, appId, { docs: app.docs.map((d) => (d.label === label ? { ...d, done } : d)) })
}

/** 낼 서류 하나 더 · 빼기 */
export function withApplyDocs(record: ClientOpsRecord, appId: string, docs: ApplyDoc[]): ClientOpsRecord {
  return withFunding(record, appId, { docs: docs.filter((d) => d.label.trim()).slice(0, 30) })
}

const DOW = ['일', '월', '화', '수', '목', '금', '토']
/** 마감 하루 전 — 서류를 언제까지 받아야 하나 */
function dayBefore(due: string): string {
  const t = new Date(`${due}T00:00:00Z`)
  t.setUTCDate(t.getUTCDate() - 1)
  return `${t.getUTCMonth() + 1}월 ${t.getUTCDate()}일(${DOW[t.getUTCDay()]})`
}

function dueLine(app: FundingApplication, today: string): string {
  if (!app.applyDueDate) return ''
  const [y, m, d] = app.applyDueDate.split('-').map(Number)
  const dow = DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
  const left = daysLeftFrom(today, app.applyDueDate)
  const dday = left === null ? '' : left > 0 ? ` (D-${left})` : left === 0 ? ' (오늘)' : ''
  return `${m}월 ${d}일(${dow})${app.applyDueTime ? ` ${app.applyDueTime}` : ''}${dday}`
}

/** 발급처 — 흔한 것만. 모르면 적지 않는다(D-825 발급처 한 장도 이 표를 읽는다) */
export const GRANT_DOC_WHERE: Readonly<Record<string, string>> = {
  국세납세증명서: '홈택스',
  지방세납세증명서: '위택스 · 정부24',
  '4대보험가입자명부': '4대사회보험 정보연계센터',
  '4대보험완납증명서': '4대사회보험 정보연계센터',
  건강보험득실확인서: '국민건강보험공단',
  법인등기부등본: '인터넷등기소',
  법인인감증명서: '등기소 · 무인발급기',
  중소기업확인서: '중소기업현황정보시스템',
  재무제표: '홈택스(표준재무제표증명)',
  부가세과세표준증명: '홈택스',
  사업자등록증: '홈택스',
  벤처기업확인서: '벤처확인종합관리시스템',
}

/**
 * D-1094 이미 부탁해 두고 기다리는 서류는 처음처럼 또 부탁하지 않는다(지난해 서류로 부탁한 명부를 신청 서류로 다시) — 새로 부탁할 것과 지난번에 부탁한 것으로 가른다.
 * 모두 부탁해 둔 것이면 그대로 다시(다시 부탁하는 글이 된다).
 */
function splitAsked(record: ClientOpsRecord, need: readonly ApplyDocView[]): { ask: readonly ApplyDocView[]; asked: string[] } {
  const waiting = new Set(awaitedNames(record, need.map((v) => v.label)))
  const ask = need.filter((v) => !waiting.has(v.label))
  return ask.length && waiting.size ? { ask, asked: need.filter((v) => waiting.has(v.label)).map((v) => v.label) } : { ask: need, asked: [] }
}
const askedLine = (asked: readonly string[]): string[] => (asked.length ? ['', `지난번에 부탁드린 ${asked.join(' · ')}도 준비되시면 함께 보내 주세요.`] : [])

/** 고객에게 보낼 서류 요청 카톡 문구 — 모자란 것만. 다 있으면 '다 받았다' 문구 */
export function grantDocRequestMessage(record: ClientOpsRecord, app: FundingApplication, today: string): string {
  const r = applyReadiness(record, app, today)
  const who = customerWho(record, `${record.companyName} 담당자님`)
  const { ask, asked } = splitAsked(record, r.needFromClient)
  if (app.fund) return fundDocRequest(app, r, who, today, ask, asked)
  const due = dueLine(app, today)
  const past = r.daysLeft !== null && r.daysLeft < 0
  const head = [`안녕하세요, ${who}.`, `'${sayName(app.programName) || '지원사업'}' 신청을 준비하고 있습니다.${due && !past ? `\n마감: ${due}` : ''}`]
  if (r.needFromClient.length === 0) {
    return [...head, '', '필요한 서류는 모두 받았습니다. 신청하시기 전에 한 번 더 살펴보고 안내드리겠습니다.'].join('\n')
  }
  const lines = ask.map((v, i) => {
    const where = GRANT_DOC_WHERE[docIdentity(v.label)]
    const why = v.state === 'expires_before_due' ? ' — 마감 전에 유효기간이 끝나 새로 발급이 필요합니다' : v.state === 'expired' ? ' — 갖고 있는 것이 만료되어 새로 발급이 필요합니다' : ''
    return `${i + 1}. ${v.label}${where ? ` (발급: ${where})` : ''}${why}`
  })
  const have = r.views.filter((v) => v.state === 'ok').map((v) => v.label)
  return [
    ...head,
    '',
    '아래 서류를 보내 주세요.',
    ...lines,
    ...askedLine(asked),
    ...(have.length ? ['', `이미 받은 서류: ${have.join(' · ')}`] : []),
    '',
    // D-1059 마감이 내일인데 '이번 주 안에' 라고 하지 않는다 · 지난 마감은 재촉하지 않는다
    r.daysLeft === null || past || r.daysLeft > 7
      ? '감사합니다.'
      : r.daysLeft <= 1
        ? `마감이 ${r.daysLeft === 0 ? '오늘' : '내일'}이라 가능하시면 지금 바로 부탁드립니다. 감사합니다.`
        : `마감이 가까워 가능하면 ${dayBefore(app.applyDueDate)}까지 부탁드립니다. 감사합니다.`,
  ].join('\n')
}

/** D-1080 정책자금 — 서류를 모아 두어야 하는 날(아직 안 열렸으면 여는 날, 열렸으면 마지막 날). 모르거나 지났으면 '' */
export function fundReadyBy(app: Pick<FundingApplication, 'applyDueDate' | 'applyOpenDate'>, today: string): string {
  if (app.applyOpenDate && app.applyOpenDate > today) return app.applyOpenDate
  return app.applyDueDate && app.applyDueDate >= today ? app.applyDueDate : ''
}

/** D-1080 정책자금 서류 부탁 — 신청하는 날(마감이 아니다) 전에 모은다. 신청은 대표님이 직접 내시므로 '신청서를 써 드린다' 고 하지 않는다 */
function fundDocRequest(app: FundingApplication, r: ApplyReadiness, who: string, today: string, ask: readonly ApplyDocView[], asked: readonly string[]): string {
  const day = (iso: string) => dayBefore(addDaysLocal(iso, 1))
  const open = app.applyOpenDate ?? ''
  const due = app.applyDueDate
  const when = due && due >= today ? (open && open !== due && open > today ? `${day(open)} ~ ${day(due)}` : open === due ? day(due) : `${day(due)}까지`) : open && open > today ? `${day(open)}부터` : ''
  const head = [`안녕하세요, ${who}.`, `'${fundSayName(app)}' 신청을 준비하고 있습니다.${when ? `\n신청하는 날: ${when}` : ''}`]
  if (r.needFromClient.length === 0) return [...head, '', `필요한 서류는 모두 받았습니다. ${when ? '신청하는 날에 맞춰 다시 안내드리겠습니다.' : '신청하는 날이 정해지면 바로 안내드리겠습니다.'}`].join('\n')
  const have = r.views.filter((v) => v.state === 'ok').map((v) => v.label)
  const by = fundReadyBy(app, today)
  const left = by ? daysLeftFrom(today, by) : null
  return [
    ...head,
    '',
    '아래 서류를 보내 주세요.',
    ...ask.map((v, i) => {
      const where = GRANT_DOC_WHERE[docIdentity(v.label)]
      const why = v.state === 'expires_before_due' ? ' — 신청하는 날 전에 유효기간이 끝나 새로 발급이 필요합니다' : v.state === 'expired' ? ' — 갖고 있는 것이 만료되어 새로 발급이 필요합니다' : ''
      return `${i + 1}. ${v.label}${where ? ` (발급: ${where})` : ''}${why}`
    }),
    ...askedLine(asked),
    ...(have.length ? ['', `이미 받은 서류: ${have.join(' · ')}`] : []),
    '',
    left === null || left > 7 ? '감사합니다.' : left <= 1 ? '신청하는 날이 바로라 가능하시면 지금 부탁드립니다. 감사합니다.' : `신청하는 날에 맞출 수 있게 가능하면 ${dayBefore(by)}까지 부탁드립니다. 감사합니다.`,
  ].join('\n')
}

/**
 * D-1065 서류 요청 문구를 보냈다고 남길 때의 줄 — 서류함 '요청한 서류' 가 읽는 꼴(이름 · 어디서 떼는지 · 새 발급본인지).
 * 예전에는 신청 건에서 부탁한 서류가 서류함에도 · 3일 뒤 확인할 할 일에도 안 남아, 부탁한 것을 잊거나 같은 서류를 다시 부탁했다.
 */
export function grantDocRequestLines(record: ClientOpsRecord, app: FundingApplication, today: string): { title: string; text: string; names: string[]; due: string } {
  const r = applyReadiness(record, app, today)
  const need = splitAsked(record, r.needFromClient).ask
  const text = need
    .map((v, i) => {
      const where = GRANT_DOC_WHERE[docIdentity(v.label)]
      const renew = v.state === 'expires_before_due' || v.state === 'expired' ? ' (기존 서류는 유효기간이 지나 새 발급본이 필요합니다)' : ''
      return `${i + 1}. ${v.label}${renew}${where ? `\n   - 발급: ${where}` : ''}`
    })
    .join('\n')
  // 확인할 날 — 보통 3일 뒤, 마감이 더 가까우면 마감 하루 전(이미 하루 안이면 오늘)
  const three = addDaysLocal(today, 3)
  const target = app.fund ? fundReadyBy(app, today) : app.applyDueDate
  const before = target && (app.fund || (r.daysLeft !== null && r.daysLeft >= 0)) ? addDaysLocal(target, -1) : ''
  const due = before && before < three ? (before > today ? before : today) : three
  return { title: `${sayName(app.programName) || '지원사업'} 신청 서류`, text, names: need.map((v) => v.label), due }
}

/** 진행 중인 신청 준비(접수 전)만 — 오늘 · 맞춤 추천에서 쓴다 */
export function openApplications(record: Pick<ClientOpsRecord, 'fundingApplications'>): FundingApplication[] {
  return record.fundingApplications.filter((a) => (a.status === 'watching' || a.status === 'preparing') && Array.isArray(a.docs))
}

/** D-1080 신청 건이 지금 어디까지 — '신청 준비 중 · 신청 1/4 ~ 1/5 · 서류 3/10' · '접수 1/5 · 결과 기다림'(카드 · 말 · 업체 한 줄이 같이) */
export function applyRunText(record: ClientOpsRecord, app: FundingApplication, today: string): string {
  const stage = applyStage(app)
  if (stage === 'waiting') return [app.submittedAt ? `접수 ${md(app.submittedAt)}` : '접수함', app.resultDueDate && app.resultDueDate >= today ? `결과 ${md(app.resultDueDate)}` : '결과 기다림'].join(' · ')
  if (stage === 'selected') return `승인 · 선정${app.resultAt ? ` ${md(app.resultAt)}` : ''}`
  if (stage === 'closed') return app.status === 'rejected' ? '안 됨' : '그만둠'
  const day = app.fund ? fundDayShort(app, today) : ''
  const due = !app.fund && app.applyDueDate ? `마감 ${md(app.applyDueDate)}` : ''
  const docs = app.docs ? applyReadiness(record, app, today) : null
  return ['신청 준비 중', day ? `신청 ${day}` : due, docs?.total ? `서류 ${docs.ready}/${docs.total}` : ''].filter(Boolean).join(' · ')
}

/* ------------------------------------------------------------------ */
/* D-152: 접수 → 결과 → 성공보수 — 신청 건의 다음 단계                    */
/* ------------------------------------------------------------------ */

export type ApplyStage = 'preparing' | 'waiting' | 'selected' | 'closed'

/** 서류 준비 중 · 접수 뒤 결과 기다림 · 선정 · 끝(탈락 · 포기) */
export function applyStage(app: Pick<FundingApplication, 'status'>): ApplyStage {
  if (app.status === 'watching' || app.status === 'preparing') return 'preparing'
  if (app.status === 'submitted' || app.status === 'reviewing') return 'waiting'
  if (app.status === 'selected') return 'selected'
  return 'closed'
}

/** 접수했다 — 접수일은 오늘(이미 있으면 그대로), 결과 발표 예정일은 알면 적는다 */
export function withApplySubmitted(record: ClientOpsRecord, appId: string, resultDueDate = ''): ClientOpsRecord {
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(resultDueDate)
  return withFunding(record, appId, { status: 'submitted', ...(ok ? { resultDueDate } : {}) })
}

/** 결과 발표 예정일만 고친다(접수 뒤 공고가 바뀐 경우) — 빈 값이면 지운다 */
export function withResultDueDate(record: ClientOpsRecord, appId: string, resultDueDate: string): ClientOpsRecord {
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(resultDueDate)
  return withFunding(record, appId, { resultDueDate: ok ? resultDueDate : undefined })
}

/** 결과가 나왔다 — 선정이면 확정 금액(알면)도 */
export function withApplyResult(record: ClientOpsRecord, appId: string, result: 'selected' | 'rejected', approvedAmount: number | null = null): ClientOpsRecord {
  return withFunding(record, appId, { status: result, ...(result === 'selected' && approvedAmount && approvedAmount > 0 ? { approvedAmount } : {}) })
}

/** 성공보수 금액 — 확정 금액 × 요율(%), 천 원 아래는 버린다 */
export function successFeeAmount(approvedAmount: number | null, ratePercent: number): number | null {
  if (!approvedAmount || approvedAmount <= 0 || !(ratePercent > 0) || ratePercent > 100) return null
  return Math.floor((approvedAmount * ratePercent) / 100 / 1000) * 1000
}

/** 요율로 센 성공보수의 메모 — 확정 금액을 고쳤을 때 이 글로 요율을 다시 읽는다(applyMoney) */
export const rateNote = (approved: number, rate: number): string => `선정 금액 ${approved.toLocaleString('ko-KR')}원 × ${rate}%`

/**
 * 선정 → 성공보수를 수금에 건다. '언제 받나' 는 날짜가 아니라 조건(협약 · 지원금 입금 뒤)이라
 * 미수금으로 잡히지 않고 '조건 대기' 로 들어간다(D-140). 이미 걸었으면 그대로.
 */
export function withSuccessFee(
  record: ClientOpsRecord,
  appId: string,
  amount: number,
  ratePercent: number | null = null,
): { record: ClientOpsRecord; created: boolean } {
  const app = record.fundingApplications.find((a) => a.id === appId)
  if (!app || !(amount > 0)) return { record, created: false }
  if (app.successFeeId && record.fees.some((f) => f.id === app.successFeeId)) return { record, created: false }
  const withFeeRec = withNewFee(record, {
    kind: 'success',
    label: `${app.programName || '지원사업'} 성공보수`,
    amount,
    conditionKind: 'custom',
    conditionText: '지원사업 협약 · 지원금 입금 뒤',
    note: ratePercent && app.approvedAmount ? rateNote(app.approvedAmount, ratePercent) : '',
    // D-1064 돈이 이미 들어온 뒤에 걸면 바로 받을 돈이다(예전에는 '입금 뒤' 조건을 영영 기다렸다)
    ...(app.executedAmount && app.executedAt ? { conditionMetAt: app.executedAt } : {}),
  })
  const fee = withFeeRec.fees[withFeeRec.fees.length - 1]
  return { record: withFunding(withFeeRec, appId, { successFeeId: fee.id }), created: true }
}

export interface BoardRow {
  clientId: string
  clientName: string
  app: FundingApplication
  stage: ApplyStage
  /** 서류 준비 중일 때만 */
  ready: number | null
  total: number | null
  needFromClient: number
  /** 마감까지(준비 중) · 결과 발표까지(기다림) · 결과 난 지(끝) */
  daysLeft: number | null
}

export interface ApplyBoard {
  /** D-157: 도전 체크만 한 공고(아직 신청 준비 전 · 마감 전) */
  challenged: BoardRow[]
  preparing: BoardRow[]
  waiting: BoardRow[]
  /** 최근 90일 안에 결과 난 것 */
  done: BoardRow[]
  /** 선정됐는데 성공보수를 아직 안 건 것 */
  feeMissing: number
}

/**
 * 모든 업체의 신청 건을 한 판으로 — 서류 준비(마감 가까운 순) · 결과 기다림(발표 가까운 순) · 최근 결과.
 * 보관한 업체는 뺀다.
 */
export function applicationBoard(records: readonly ClientOpsRecord[], today: string): ApplyBoard {
  const board: ApplyBoard = { challenged: [], preparing: [], waiting: [], done: [], feeMissing: 0 }
  for (const r of records) {
    if (r.archivedAt) continue
    for (const app of r.fundingApplications) {
      // D-211: 손으로 적은 정책자금 건은 지원사업 신청 진행판에 없다(activeApplications 와 같은 기준)
      if (!isGrantApp(app)) continue
      const stage = applyStage(app)
      const base = { clientId: r.id, clientName: r.companyName, app, stage }
      if (isGrantBookmark(app)) {
        const left = app.applyDueDate ? daysLeftFrom(today, app.applyDueDate) : null
        if (left === null || left >= 0) board.challenged.push({ ...base, ready: null, total: null, needFromClient: 0, daysLeft: left })
      } else if (stage === 'preparing') {
        const rd = app.docs ? applyReadiness(r, app, today) : null
        board.preparing.push({ ...base, ready: rd?.ready ?? null, total: rd?.total ?? null, needFromClient: rd?.needFromClient.length ?? 0, daysLeft: app.applyDueDate ? daysLeftFrom(today, app.applyDueDate) : null })
      } else if (stage === 'waiting') {
        board.waiting.push({ ...base, ready: null, total: null, needFromClient: 0, daysLeft: app.resultDueDate ? daysLeftFrom(today, app.resultDueDate) : null })
      } else {
        const ago = app.resultAt ? daysLeftFrom(app.resultAt, today) : null
        if (ago !== null && ago > 90) continue
        if (ago === null && stage === 'closed') continue
        board.done.push({ ...base, ready: null, total: null, needFromClient: 0, daysLeft: ago })
        if (stage === 'selected' && !(app.successFeeId && r.fees.some((f) => f.id === app.successFeeId))) board.feeMissing += 1
      }
    }
  }
  const byDays = (a: BoardRow, b: BoardRow) => (a.daysLeft ?? 9999) - (b.daysLeft ?? 9999)
  board.challenged.sort(byDays)
  board.preparing.sort(byDays)
  board.waiting.sort(byDays)
  board.done.sort((a, b) => (a.daysLeft ?? 9999) - (b.daysLeft ?? 9999))
  return board
}

/**
 * 고객 화면에 올릴 서류 요청 — 모자란 것 중 이미 요청해 둔 것(같은 서류 이름)은 뺀다.
 * 고객이 올린 파일은 서류함으로 들어오고(D-148), 들어오면 이 목록에서 저절로 '있음' 이 된다.
 */
export function portalRequestTitles(record: ClientOpsRecord, app: FundingApplication, today: string, alreadyRequested: readonly string[]): string[] {
  const asked = new Set(alreadyRequested.map(docIdentity))
  return applyReadiness(record, app, today)
    .needFromClient.map((v) => v.label)
    .filter((l) => !asked.has(docIdentity(l)))
}

/** 업체 상세에 '지원사업 신청' 탭을 보일 건 — 공고에서 만든 건이 준비 · 결과 기다림이거나, 선정됐는데 성공보수를 안 걸었을 때 */
export function activeApplications(record: Pick<ClientOpsRecord, 'fundingApplications' | 'fees'>): FundingApplication[] {
  return record.fundingApplications.filter((a) => {
    if (!a.docs && !a.noticeId) return false
    const st = applyStage(a)
    if (st === 'preparing' || st === 'waiting') return true
    // D-1080 정책자금은 성공보수가 계약에 걸려 있다 — 들어온 돈을 적을 때까지 탭을 둔다
    if (a.fund) return st === 'selected' && !a.executedAmount
    return st === 'selected' && !(a.successFeeId && record.fees.some((f) => f.id === a.successFeeId))
  })
}

/* ------------------------------------------------------------------ */
/* D-153: 지원금 입금 → 성공보수 · 고객에게 알릴 소식 · 올해 성과          */
/* ------------------------------------------------------------------ */

/**
 * 지원금이 실제로 들어왔다 — 신청 건에 실제 입금액 · 날짜를 적고, 이 신청에 걸린 성공보수(조건 대기)를
 * '조건 충족' 으로 바꿔 지금 받을 돈으로 만든다. 이미 받은 성공보수 · 이미 충족된 것은 그대로.
 */
export function withApplyExecuted(record: ClientOpsRecord, appId: string, amount: number, date: string): { record: ClientOpsRecord; feeUnlocked: boolean } {
  const app = record.fundingApplications.find((a) => a.id === appId)
  if (!app || !(amount > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { record, feeUnlocked: false }
  let next = withFunding(record, appId, { executedAmount: amount, executedAt: date })
  // D-1039 일부를 먼저 받아 나눈 나머지도 같은 성공보수다
  const wait = feeFamily(next.fees, app.successFeeId).filter((f) => !f.receivedAt && !f.conditionMetAt && f.conditionKind !== 'date')
  for (const fee of wait) next = withFee(next, fee.id, { conditionMetAt: date })
  return { record: next, feeUnlocked: wait.length > 0 }
}

export type ApplyNewsKind = 'submitted' | 'selected' | 'rejected'

/**
 * 고객에게 알릴 소식 — 고객 화면 소식 · 카톡에 같은 글. 고객에게 보이는 글이라 우리 쪽 사정(성공보수 · 요율 · 메모)은 넣지 않는다.
 */
export function applyNews(record: Pick<ClientOpsRecord, 'representativeName' | 'companyName'> & WhoRecord, app: FundingApplication, kind: ApplyNewsKind, today?: string): { title: string; body: string; kakao: string } {
  // D-1032 손으로 적은 건은 정책자금(대출 · 보증)일 수 있다 — '협약 · 지원금 수령' 이라고 하지 않는다
  const byHand = !isGrantApp(app)
  const name = sayName(app.programName) || '지원사업'
  const dayText = (iso?: string | null) => {
    if (!iso) return ''
    const [y, m, d] = iso.split('-').map(Number)
    return `${m}월 ${d}일(${DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]})`
  }
  let title = ''
  let body = ''
  if (kind === 'submitted') {
    // D-1080 정책자금은 대표님이 직접 내신다 — 우리가 접수했다고 쓰지 않는다
    title = app.fund ? `'${fundSayName(app)}' 신청이 접수되었습니다` : `'${name}' 신청을 접수했습니다`
    // 발표일이 지났으면 '예정입니다' 라고 하지 않는다
    body = app.resultDueDate && (!today || app.resultDueDate >= today) ? `결과 발표는 ${dayText(app.resultDueDate)} 예정입니다. 결과가 나오면 바로 알려 드리겠습니다.` : '결과가 나오면 바로 알려 드리겠습니다.'
  } else if (kind === 'selected' && byHand) {
    title = `'${name}' 신청이 승인되었습니다`
    body = `${app.approvedAmount ? `확정 금액은 ${app.approvedAmount.toLocaleString('ko-KR')}원입니다. ` : ''}약정부터 입금까지 이어서 안내드리겠습니다. 축하드립니다.`
  } else if (byHand && kind === 'rejected') {
    title = `'${name}' 결과 안내`
    body = '아쉽게도 이번에는 승인되지 않았습니다. 까닭을 확인해 보완하고, 다음 방법을 함께 준비하겠습니다.'
  } else if (kind === 'selected') {
    title = `'${name}'에 선정되었습니다`
    body = `${app.approvedAmount ? `선정 금액은 ${app.approvedAmount.toLocaleString('ko-KR')}원입니다. ` : ''}협약 · 지원금 수령 절차를 이어서 안내드리겠습니다. 축하드립니다.\n사업이 끝날 때까지 대표자 · 주소 · 사업 계획이 바뀔 것 같으면, 바꾸시기 전에 먼저 알려 주세요.`
  } else {
    title = `'${name}' 결과 안내`
    body = '아쉽게도 이번에는 선정되지 않았습니다. 평가 의견을 확인해 보완하고, 맞는 다음 공고를 함께 준비하겠습니다.'
  }
  const who = customerWho(record, `${record.companyName} 담당자님`)
  return { title, body, kakao: `안녕하세요, ${who}.\n${title}.\n${body}` }
}

export interface GrantYearStats {
  year: number
  /** 그해 접수한 건 */
  submitted: number
  selected: number
  rejected: number
  /** 선정 ÷ (선정 + 탈락), 결과가 하나도 없으면 null */
  selectionRate: number | null
  /** 선정 금액 합계(그해 선정) */
  approvedTotal: number
  /** 그해 선정 건에 건 성공보수 합계 · 그중 받은 돈 */
  feeTotal: number
  feeReceived: number
}

/** 올해 지원사업 성과 — 결과가 난 날(선정 · 탈락) · 접수한 날 기준. 보관한 업체도 성과에는 넣는다 */
export function grantYearStats(records: readonly ClientOpsRecord[], year: number): GrantYearStats {
  const y = String(year)
  const s: GrantYearStats = { year, submitted: 0, selected: 0, rejected: 0, selectionRate: null, approvedTotal: 0, feeTotal: 0, feeReceived: 0 }
  for (const r of records) {
    for (const a of r.fundingApplications) {
      if (!isGrantApp(a)) continue
      if (a.submittedAt?.startsWith(y)) s.submitted += 1
      if (!a.resultAt?.startsWith(y)) continue
      if (a.status === 'selected') {
        s.selected += 1
        s.approvedTotal += a.approvedAmount ?? 0
        for (const fee of feeFamily(r.fees, a.successFeeId)) {
          if (!fee.amount) continue
          s.feeTotal += fee.amount
          if (fee.receivedAt) s.feeReceived += keptOf(fee) ?? 0
        }
      } else if (a.status === 'rejected') s.rejected += 1
    }
  }
  s.selectionRate = s.selected + s.rejected > 0 ? s.selected / (s.selected + s.rejected) : null
  return s
}
