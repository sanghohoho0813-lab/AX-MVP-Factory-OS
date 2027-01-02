/**
 * 확인함 (D-158) — 프로그램이 먼저 준비하고, 대표는 '맞아요 / 아니에요' 만 고른다.
 *
 * 업체 기록 · 올린 서류 · 받아 둔 공고를 읽어 결정할 거리를 한 줄씩 만든다.
 *   fact   자료에서 읽은 회사 정보(설립일 · 매출 …) — 맞으면 업체 정보로, 아니면 다시 묻지 않는다
 *   module 모듈 판정이 '가능성 높음' — 맞으면 그 일을 할 일로 건다(3일 뒤)
 *   grant  조건이 꼭 맞는 공고(마감 전) — 맞으면 '도전해 볼 만함' 체크(마감이 일정 · 오늘에)
 *   doc    서류 유효기간 끝남 · 14일 안 — 맞으면 서류 요청 문구를 복사
 *   money  (D-160) 받기로 한 날이 지난 돈(미수금) — 맞으면 입금 요청 문구를 복사(활동 기록에 남김)
 *   stale  (D-160) 기한이 일주일 넘게 지난 진행 중 업무 — 맞으면 기한을 2주 뒤로 다시 잡는다
 *   next   (D-160) 다음 약속이 없거나 일주일 넘게 지남 — 맞으면 프로그램이 고른 약속 · 날짜로 잡는다
 *   followup (D-160) 오래 조용한 잠재고객 — 맞으면 다시 연락 문구를 복사(활동 기록에 남김)
 *   shelf    (D-183) 서류함 정리 — 기타 칸 파일을 맞는 칸으로(파일 이름으로 제안 · 모르면 고르기) · 겹친 서류는 최신 것만
 *   apply    (D-1032) 신청한 뒤 챙기기 — 냈나요 · 결과 나왔나요 · 돈이 들어왔나요(grants/applyFollow)
 *   hire     (D-1107) 채용 · 정규직 전환 · 육아휴직 계획 — 참여 신청은 냈는지 · 뽑으셨는지 · 때가 정해졌는지(hirePlan)
 *   handed   (D-1120) 세무사 · 노무사 · 변리사 · 법무사께 넘긴 일 — 오래 소식이 없으면 여쭤볼 글을 복사(handed)
 *   autofill (D-183) 서류에서 바로 넣은 중요한 값 — 맞으면 끝, 아니면 하나씩 다시 확인(값을 비우고 '맞나요?' 로)
 * 한 번 답한 것은 업체 기록 `decided` 에 남아 다시 묻지 않는다. 판정 글이 바뀌면(새 서류) 다시 묻는다.
 *
 * 규칙 계산이다 — 외부 호출 · LLM 0. 저장은 업체 기록 payload 하나(DB 변경 없음).
 */

import { slotText, slotsAskId, slotsDue, slotsWaiting } from './askSlots'
import { overPromised, toldWord } from './workPromise'
import type { ClientOpsRecord, ShareholderRelation } from '../types/clientOps'
import { localDateOf, nowDate } from '../lib/appClock'
import { contractStageOf } from '../types/clientOps'
import { factDef, pendingFacts, readFact, sameFactValue, withFactConfirmed, withFactDecisions, withFactValue, withRecheckFacts } from './customerFacts'
import { birthFromRrnPrefix, bizNoKind, corpNoChecksumOk } from './koreanDocParser'
import { entityKindOf } from './clientOrder'
import { docShelfSummary, moveDocTo, moveTargets, newestOf, otherCellSuggestion, withDedupedShelf } from './docShelf'
import { allDocumentMetas } from './clientOpsDocuments'
import { OTHER_DOC_LABEL } from './docClassify'
import { buildInsights } from './clientInsights'
import { RELATION_LABEL } from './taxPlan'
import { documentsWithExpiry } from './clientOpsAlerts'
import { buildDocumentRequestMessage } from './clientOpsMessages'
import { deadlineOf, matchesFor, type GrantNotice } from './grants/grantMatch'
import { profileOfRecord } from './grants/grantProfile'
import { applicationFor, isSeasonApp, otherTrack, withApplyExecuted, withGrantApplication, withGrantChallenge } from './grants/grantApply'
import { grantBriefOf, type GrantBrief } from './grants/grantBrief'
import { conditionText, doneClaimsOf, feeStateOf, fundingClaimText, fundingFactsOf, newFundingClaims, lateTogether, laterOfSameMonthly, quietMonth } from './feeStatus'
import { withFee, withService } from './clientOpsService'
import { isMovedIn, withActivity } from './clientOpsActivity'
import { addDaysLocal, friendlyDate, nextSuggestions, withNextAction } from './clientOpsNextAction'
import { apptPath, minutesNow } from './apptDue'
import { noNextQuiet } from './nudgeRest'
import { salesStageOf } from './salesPipeline'
import { feeFamily, feeSayName, feeToldOn } from './feeParts'
import { leftAs, leftFeesText, leftWorkOf, withLeftDropped, withoutLeft } from './leftClient'
import { againBoardOnly, recontactOf, type ContactTouch } from './recontact'
import { SERVICES, allServiceMetas } from '../content/clientOpsCatalog'
import type { ServiceKey } from '../types/clientOps'
import { koCompare } from '../lib/koCompare'

// D-481 이름표 · 주말 피하기는 작은 파일에 — 오늘 화면이 판정 엔진을 받기 전에 그릴 수 있게(여기서 다시 내보낸다)
import { DECISION_BULK_KINDS, DECISION_KIND_LABEL, weekdayOnOrAfter, type DecisionKind } from './decisionLabels'
import { isRetryable, rejectReasonText, retryHits } from './grants/grantRetry'
import { applyAsks, withApplyAnswer, type ApplyAnswer } from './grants/applyFollow'
import { customerWho } from './customerWho'
import { keepAsks, keepCoversDoc } from './keepRights'
import { waitingUploads } from './uploadWaiting'
import { isStuck, openRequests, requestProgress, stuckKey, timesAsked, withItemOff } from './docRequests'
import { askFactsText, factsWaiting } from './askFacts'
import { expertCall, handedAsks, withHandedAsked } from './handed'
import { planAskId, planAsks, planInfo, planTitle, planWhat, withPlanApplied, withPlanNotYet, withPlanOff, withPlanStill } from './hirePlan'
import { planWhenText } from './hirePlanShape'
export { DECISION_BULK_KINDS, DECISION_KIND_LABEL, weekdayOnOrAfter }
export type { DecisionKind }

export type DecisionEffect =
  | { type: 'fact'; pendingId: string }
  | { type: 'todo'; text: string; dueInDays: number }
  | { type: 'grant'; noticeId: string }
  /** D-1092 공고가 나오기 전에 준비하던 건을 진짜 공고에 잇는다 */
  | { type: 'grant-join'; noticeId: string; appId: string }
  /** log: 맞아요(복사)를 누르면 활동 기록에 남길 한 줄 */
  | { type: 'copy'; text: string; log?: string; docs?: { key: string; label: string }[]; /** D-1120 전문가께 여쭌 것이면 그 줄의 id */ handedId?: string }
  | { type: 'next'; text: string; date: string }
  | { type: 'due'; serviceKey: ServiceKey; date: string }
  /** D-985 업무를 끝내 받을 때가 된 돈 — 조건 충족(오늘)으로(입금은 아니다) */
  | { type: 'fee-claim'; feeId: string; on?: string | null }
  /** D-183: 서류함 파일 옮기기 — to 는 moveTargets 의 값(고르는 결정이면 답할 때 채운다) */
  | { type: 'shelf-move'; fromKey: string; to: string }
  /** D-183: 겹친 서류 — keep 만 남긴다(파일은 보관함에 그대로) */
  | { type: 'shelf-dedupe'; keys: string[]; keep: string }
  /** D-183: 바로 넣은 값 — [아니요] 면 이 값들을 다시 확인으로 */
  | { type: 'recheck'; logId: string; items: { key: string; value: string }[] }
  /** D-210: 개인사업자의 '법인등록번호' 칸(주민등록번호일 수 있음)을 비운다 — 확인할 정보에 남은 같은 칸 후보도 함께 */
  | { type: 'clear-corp-number' }
  /** D-303: 주주명부에서 관계를 몰라 '기타' 로 둔 주주 — 고른 관계로(relation 은 답할 때 채운다) */
  | { type: 'holder-relation'; rowId: string; relation: string }
  /** D-1032 신청한 뒤 — 냈나요 · 결과(고른 것은 답할 때 채운다) · 돈이 들어왔나요 */
  | ({ type: 'apply' } & ApplyAnswer)
  /** D-1107 참여 신청을 냈다고 한 것 — 나머지(뽑았어요 · 때)는 창에서 적는다 */
  | { type: 'hire'; planId: string; ask: 'apply' | 'done' | 'when' | 'still' }
  /** D-1110 인증을 다시 신청했다 · 연차료를 냈다 — 답만 남는다(같은 칸을 안내 · 일정이 읽는다) */
  | { type: 'keep'; dueId: string }
  /** D-1040 이탈 · 계약을 되돌린 곳 — 남은 받을 돈을 빼고 서류 요청을 끝낸다 */
  /** D-1133 네 번 부탁해도 안 온 서류 — [안 받기로] 면 그 줄을 뺀다 · [더 기다릴게요] 는 답만 남고 한 번 더 부탁할 수 있다 */
  | { type: 'doc-stuck'; reqId: string }
  | { type: 'left-drop'; leftId: string; feeIds: string[]; reqIds: string[]; works?: string[]; todoIds: string[] }

export interface Decision {
  /** 업체 안에서 변하지 않는 이름 — 답을 이 이름으로 남긴다 */
  id: string
  clientId: string
  clientName: string
  kind: DecisionKind
  /** 무엇을 정하나(진하게) */
  title: string
  /** 왜 묻나 — 근거 한 줄 */
  why: string
  yesLabel: string
  noLabel: string
  effect: DecisionEffect
  /** 더 볼 곳(업체 상세 탭 · 모듈) */
  openPath: string | null
  /** 그 링크의 글 — 없으면 '자세히' */
  openLabel?: string
  /** 작을수록 먼저 */
  rank: number
  /** D-1032 [맞아요] 가 답이 아니라 그 화면에서 적는 일이면 갈 곳(금액을 몰라 한 번에 못 적을 때) */
  yesPath?: string
  /** D-160: [맞아요] 뒤 알림 글(없으면 효과 종류로 정한다) */
  doneText?: string
  /** D-182: 맞는 공고 — '자세히' 를 누르면 그 자리에서 펼칠 핵심(금액 · 기간 · 대상 · 맞는 조건) */
  grant?: GrantBrief
  /** D-183: '자세히' 로 펼칠 줄(바로 넣은 값 하나하나 등) */
  rows?: { label: string; value: string; note?: string }[]
  /** D-183: 고르는 결정 — 고른 값으로 [맞아요] (기타 칸 '무슨 서류인가요?') */
  choices?: { value: string; label: string }[]
  /** D-303: 고르는 칸 앞 글 · 비어 있을 때 글(없으면 서류 고르기 글) */
  choiceLabel?: string
  choicePrompt?: string
  /** D-183: [아니에요] 뒤 알림 글(없으면 '다시 묻지 않습니다') */
  noText?: string
}

/** D-183: 서류에서 바로 넣었을 때 한 번 더 보는 값 — 신청 · 제출에 쓰는 사실 + 대표 생년월일(창업감면 나이) */
export function isImportantFactKey(key: string): boolean {
  return key === 'representativeBirth' || Boolean(factDef(key)?.hard)
}

export interface DecisionAnswer {
  a: 'yes' | 'no'
  at: string
}

/** 짧고 안정적인 글자 지문 — 판정 글이 바뀌면 다른 이름이 되게 */
function sig(text: string): string {
  let h = 0
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}

/**
 * D-1017 '다음 약속이 없어요' 를 언제부터 물을지 — 이미 일하던 고객을 옮겨 온 곳은 등록하고 한 주 뒤부터 업체마다 다른 날에.
 * 고객 30곳을 엑셀로 옮긴 첫날 같은 물음 29줄이 쏟아지고, 다 [잡기] 를 누르면 통화 29건이 한 날에 잡혔다.
 * 끝난 고객으로 옮겨 온 곳에는 '계약 고객인데' 라고 묻지 않는다.
 */
function askNextFrom(record: ClientOpsRecord): string {
  const stage = contractStageOf(record.status)
  const made = record.createdAt ? localDateOf(record.createdAt) : ''
  const signed = record.contract.signedAt
  const movedIn = stage !== 'pre' && !!made && (isMovedIn(record) || (isYmd(signed) && signed < made))
  if (!movedIn) return ''
  return stage === 'closed' ? '9999' : addDaysLocal(made, 7 + (parseInt(sig(record.id), 36) % 21))
}

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`
const isYmd = (d: string | null | undefined): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
const won = (n: number) => `${n.toLocaleString('ko-KR')}원`
/** 업무 이름 — 모르는 칸(지운 항목)은 null (serviceMeta 처럼 첫 항목 이름으로 바꿔 부르지 않는다) */
const serviceName = (key: string): string | null => (SERVICES.find((m) => m.key === key) ?? allServiceMetas().find((m) => m.key === key))?.shortLabel ?? null


/** 받을 돈 — 입금 요청 문구(고객에게 보내는 말 · 안쪽 말 없음) */
export function paymentReminderMessage(record: ClientOpsRecord, label: string, amount: number | null, dueDate: string): string {
  const what = `${feeSayName(label) || '용역 대금'}${amount ? ` ${won(amount)}` : ''}`
  // 여러 달 밀린 매달 돈은 날을 말하지 않는다(dueDate '')
  const when = dueDate ? `의 입금 예정일(${Number(dueDate.slice(5, 7))}월 ${Number(dueDate.slice(8, 10))}일)이 지나 확인차` : ' 입금이 아직 확인되지 않아'
  return `${customerWho(record)}, 안녕하세요. ${what}${when} 연락드립니다. 이미 보내셨다면 말씀 부탁드리고, 아직이시면 편하실 때 입금 부탁드립니다. 감사합니다.`
}

/** D-1026 업체마다 업무 일기에 적힌 마지막 연락(recontact journalTouch) — 못 읽었거나 남의 화면이면 null(그때는 '다시 연락' 을 묻지 않는다) */
export type DecisionTouch = ReadonlyMap<string, ContactTouch> | null

/** 업체 하나의 결정 거리 — 이미 답한 것은 뺀다 */
export function buildDecisions(record: ClientOpsRecord, today: string, notices: readonly GrantNotice[], usable: (key: string) => boolean = () => true, touch: DecisionTouch = null): Decision[] {
  // D-1107 일을 마친 고객에게도 채용 계획 안내는 나간다 — 그래서 그 물음만은 여기서도 묻는다(떠난 곳은 planAsks 가 뺀다)
  const closed = contractStageOf(record.status) === 'closed'
  if (record.archivedAt !== null || (closed && !planAsks(record, today).length && !keepAsks(record, today).length && !handedAsks(record, today).length && !openRequests(record).some((r) => isStuck(record, r)))) return []
  const answered = record.decided ?? {}
  const out: Decision[] = []
  const base = { clientId: record.id, clientName: record.companyName }
  const push = (d: Omit<Decision, 'clientId' | 'clientName'>): boolean => {
    const prev = answered[d.id]
    // D-161: 받을 돈 · 서류(D-1032 신청한 일도)는 답한 뒤 14일이 지나도 그대로면 다시 묻는다(나중에 = 영영 아님). 다른 종류는 한 번 답하면 끝
    // D-210: 답한 날은 로컬 날짜로(한국 오전 9시 전에 답하면 UTC 로 하루 전이 되어 하루 일찍 다시 물었다)
    const answeredOn = prev ? localDateOf(prev.at) : ''
    if (prev && (d.id.startsWith('left:') || !((d.kind === 'money' || d.kind === 'doc' || d.kind === 'apply' || d.kind === 'handed' || (d.kind === 'hire' && !d.id.startsWith('hire:when:'))) && isYmd(answeredOn) && daysBetween(answeredOn, today) >= 14))) return false
    out.push({ ...base, ...d })
    return true
  }

  // 0) D-210: 개인사업자인데 '법인등록번호' 칸에 13자리 — 예전 서류 읽기가 '주민(법인)등록번호' 칸의 주민등록번호를 넣었을 수 있다.
  //    주민등록번호는 저장하지 않는다(절대 규칙) — 지울지 대표에게 묻는다(묻지 않고 지우지 않는다). 번호는 화면에 다 보이지 않게.
  //    법인 이름((주) 등)이거나 법인번호 검증 숫자가 맞는 번호는 묻지 않는다(사업자번호를 잘못 적은 법인일 뿐) — 생년월일 + 성별 자리 모양일 때만
  const individual = bizNoKind(record.businessNumber) === 'individual' && entityKindOf({ companyName: record.companyName }) !== 'corporation'
  const rrnLike = (v: string) => {
    const d = v.replace(/\D/g, '')
    return d.length === 13 && /[1-8]/.test(d[6]) && birthFromRrnPrefix(d.slice(0, 6), d[6]) !== undefined && !corpNoChecksumOk(d)
  }
  const corpInField = individual && rrnLike(record.corporateNumber ?? '')
  const corpInInbox = individual && (record.factInbox ?? []).some((c) => c.key === 'corporateNumber' && rrnLike(c.value))
  if (corpInField || corpInInbox) {
    push({
      id: 'rrn-check:corporateNumber',
      kind: 'fact',
      title: "개인사업자인데 '법인등록번호' 칸에 13자리 번호가 있어요 — 주민등록번호일 수 있어요. 지울까요?",
      why: `사업자등록번호(${record.businessNumber})로 보면 개인사업자예요. 개인사업자는 법인등록번호가 없어요. 주민등록번호는 저장하지 않아요.`,
      yesLabel: '지우기',
      noLabel: '법인번호가 맞아요',
      effect: { type: 'clear-corp-number' },
      openPath: `/ops/clients/${record.id}?tab=overview`,
      rank: 1,
    })
  }

  // 1) 자료에서 읽은 정보 — 맞나요?
  try {
    // D-210: 개인사업자의 법인등록번호 후보는 위 '지울까요?' 로 묻는다(번호를 화면에 그대로 띄우지 않게)
    for (const p of pendingFacts(record).filter((x) => !(individual && x.key === 'corporateNumber' && rrnLike(x.value))).slice(0, 6)) {
      push({
        id: `fact:${p.id}`,
        kind: 'fact',
        title: `${p.label} ${p.display}${p.current && p.current !== p.display ? ` (지금 적힌 값 ${p.current})` : ''} — 맞나요?`,
        why: `${p.sourceLabel}에서 읽었습니다`,
        yesLabel: '맞아요 · 넣기',
        noLabel: '틀려요',
        effect: { type: 'fact', pendingId: p.id },
        openPath: `/ops/clients/${record.id}?tab=smart`,
        rank: 10,
      })
    }
  } catch {
    // 사실 창고가 실패해도 다른 결정 거리는 보인다
  }

  // 2) 모듈 판정 — 해 볼 만한 일
  try {
    for (const ins of buildInsights(record, today, notices, usable)) {
      if (!ins.action || !(ins.tone === 'good' || ins.tone === 'maybe') || ins.key === 'grants') continue
      push({
        id: `module:${ins.key}:${sig(ins.action)}`,
        kind: 'module',
        title: ins.action,
        why: `${ins.label} 판정 — ${ins.headline}`,
        yesLabel: '할 일로 걸기',
        noLabel: '지금은 아님',
        effect: { type: 'todo', text: `${record.companyName} · ${ins.action}`, dueInDays: 3 },
        openPath: ins.openPath,
        rank: ins.tone === 'good' ? 20 : 30,
      })
    }
  } catch {
    // 한 모듈 엔진이 실패해도 멈추지 않는다
  }

  // 3-00) D-1092 미리 준비하던 사업의 진짜 공고가 올라왔다 — 그 건에 이을까요?(이름이 비슷할 뿐일 수 있어 저절로 잇지 않는다)
  if (usable('grants') && notices.length) {
    let joins = 0
    for (const a of record.fundingApplications.filter(isSeasonApp)) {
      if (joins >= 3) break
      const n = notices.find((x) => x.source !== 'example' && deadlineOf(x, today).state !== 'closed' && !record.fundingApplications.some((y) => y.noticeId === x.id && !otherTrack(y.programName, a.programName)) && applicationFor({ fundingApplications: [a] }, x))
      if (!n) continue
      joins += 1
      const d = deadlineOf(n, today)
      push({
        id: `join:${a.id}:${n.id}`,
        kind: 'grant',
        title: `준비하던 '${a.programName.length > 30 ? `${a.programName.slice(0, 30)}…` : a.programName}' 공고가 나왔어요 — 신청 건에 이을까요?`,
        why: `${n.title}${n.agency ? ` · ${n.agency}` : ''} · ${d.label}${n.applyEnd ? `(${md(n.applyEnd)}까지)` : ''}`,
        yesLabel: '이 공고 맞아요',
        noLabel: '다른 사업이에요',
        effect: { type: 'grant-join', noticeId: n.id, appId: a.id },
        openPath: `/ops/clients/${encodeURIComponent(record.id)}?tab=funding`,
        rank: 31,
        doneText: '신청 건에 이었어요 — 공고 주소 · 마감이 들어갔고, 마감을 일정 · 오늘에 띄웁니다',
      })
    }
  }

  // 3-0) D-641 작년에 떨어진 사업이 다시 올라왔다 — 다시 도전할까요?(떨어진 건이 있을 때만 계산 · 지난 까닭을 같이)
  const retried = new Set<string>()
  if (usable('grants') && notices.length && record.fundingApplications.some(isRetryable)) {
    try {
      for (const h of retryHits(record, matchesFor(notices, profileOfRecord(record, today), today, { includeUpcoming: true })).slice(0, 2)) {
        retried.add(h.match.notice.id)
        const why = rejectReasonText(h.app)
        push({
          id: `retry:${h.match.notice.id}`,
          kind: 'grant',
          title: `작년에 떨어진 '${h.app.programName.length > 30 ? `${h.app.programName.slice(0, 30)}…` : h.app.programName}' 공고가 다시 올라왔어요 — 다시 도전할까요?`,
          why: `${h.match.deadline.label}${h.match.notice.amountText ? ` · ${h.match.notice.amountText}` : ''} · 지난번: ${why || '까닭을 아직 안 적었어요'}`,
          yesLabel: '다시 도전',
          noLabel: '이번엔 안 함',
          effect: { type: 'grant', noticeId: h.match.notice.id },
          openPath: `/ops/clients/${encodeURIComponent(record.id)}?tab=funding`,
          rank: 32,
          doneText: '다시 도전 체크 — 지난번 까닭을 신청 건에 이었어요 · 마감을 일정 · 오늘에 띄웁니다',
          grant: grantBriefOf(h.match),
        })
      }
    } catch {
      // 공고 판정이 실패해도 멈추지 않는다
    }
  }

  // 3) 꼭 맞는 공고 — 도전해 볼까요? (이미 신청 건이 있는 공고 · 마감 지난 공고는 빼고, 마감 가까운 둘)
  if (usable('grants') && notices.length) {
    try {
      const fits = matchesFor(notices, profileOfRecord(record, today), today)
        .filter((m) => m.verdict === 'fit' && !applicationFor(record, m.notice) && !retried.has(m.notice.id))
        .sort((a, b) => (a.deadline.days ?? 9999) - (b.deadline.days ?? 9999))
        .slice(0, 2)
      for (const m of fits) {
        push({
          id: `grant:${m.notice.id}`,
          kind: 'grant',
          title: `${m.notice.title} — 도전해 볼까요?`,
          why: `지역 · 업력 · 업종 조건이 맞습니다 · ${m.deadline.label}${m.notice.amountText ? ` · ${m.notice.amountText}` : ''}`,
          yesLabel: '도전해 볼 만함',
          noLabel: '안 함',
          effect: { type: 'grant', noticeId: m.notice.id },
          // 다른 공고까지 보는 곳 — '자세히' 는 그 자리에서 이 공고만 펼친다(D-182)
          openPath: `/grants?view=clients&client=${encodeURIComponent(record.id)}`,
          rank: 40,
          grant: grantBriefOf(m),
        })
      }
    } catch {
      // 공고 판정이 실패해도 멈추지 않는다
    }
  }

  // 4) 서류 기한 — 끝났거나 14일 안. 맞으면 서류 요청 문구 복사
  //    5e 가 한참 앞서 알리고 묻는 인증 · 확인서는 뺀다(끝나기 14일 전은 이미 늦다) — 거기서 챙기지 않는 것(계약 전 · 끝난 지 오래된 것)은 그대로 묻는다
  const due = documentsWithExpiry(record, today).filter(({ meta, view }) => view.daysLeft !== null && view.daysLeft <= 14 && !keepCoversDoc(record, meta.label, view.expiresOn, today))
  if (due.length && salesStageOf(record) !== 'lost') {
    const first = due[0]
    const names = due.map((d) => d.meta.label).slice(0, 3).join(' · ')
    push({
      // D-161: 서류가 많아도 이름이 길어지지 않게(400자를 넘으면 저장할 때 답이 버려졌다)
      id: `doc:${sig(due.map((d) => `${d.meta.key}@${d.view.expiresOn}`).join(','))}`,
      kind: 'doc',
      title: `${names}${due.length > 3 ? ` 외 ${due.length - 3}가지` : ''} 새로 받기 — 요청할까요?`,
      why: (first.view.daysLeft ?? 0) < 0 ? `${first.meta.label} 유효기간이 ${md(first.view.expiresOn)}에 끝났습니다` : `${first.meta.label} 유효기간이 ${md(first.view.expiresOn)}에 끝납니다`,
      yesLabel: '요청 문구 복사',
      noLabel: '나중에',
      // D-161: 고객 플랫폼이 연결된 업체면 고객 화면 '요청받은 서류' 에도 올린다(서류마다 한 줄)
      effect: { type: 'copy', text: buildDocumentRequestMessage(record, today), docs: due.map((x) => ({ key: x.meta.key, label: x.meta.label })) },
      openPath: `/ops/clients/${record.id}?tab=docs`,
      rank: (first.view.daysLeft ?? 0) < 0 ? 15 : 35,
    })
  }

  const stage = salesStageOf(record)
  const contracted = contractStageOf(record.status) === 'signed'

  // 4b) D-1040 일이 멈춘 곳(이탈 · 계약을 되돌림)에 남은 받을 돈 · 서류 요청 — 받지 않기로 했는지 한 번 묻는다
  // 멈춘 곳이면 새로 적은 돈만 때맞춰 묻는다
  const live = withoutLeft(record).fees
  const left = leftWorkOf(record)
  if (left) {
    const reqs = left.requests.length
    push({
      id: left.id,
      kind: left.fees.length ? 'money' : 'doc',
      title: left.fees.length
        ? `남은 받을 돈${left.total ? ` ${won(left.total)}` : ` ${left.fees.length}건`} — 받지 않기로 했나요?`
        : reqs
          ? `부탁한 서류 — 이제 안 받아도 되나요?`
          : `이 계약으로 시작한 업무 ${left.works.length}개 — 시작 전으로 돌릴까요?`,
      why: `${left.as === 'lost' ? '이탈로 옮긴 곳이에요' : '계약 전으로 되돌린 곳이에요'}${left.fees.length ? ` · ${leftFeesText(left.fees)}` : ''}${reqs && left.fees.length ? ` · 부탁한 서류 요청 ${reqs}건도 끝내요` : ''}${left.works.length && (reqs || left.fees.length) ? ` · 이 계약으로 시작한 업무 ${left.works.length}개도 시작 전으로` : ''}`,
      yesLabel: left.fees.length ? '네, 빼 주세요' : reqs ? '네, 끝내 주세요' : '네, 돌려 주세요',
      noLabel: left.fees.length ? '아니요, 받을 돈이에요' : reqs ? '아니요, 받을 거예요' : '아니요, 하는 일이에요',
      effect: { type: 'left-drop', leftId: left.id, feeIds: left.fees.map((f) => f.id), reqIds: left.requests.map((r) => r.id), works: left.works, todoIds: left.requests.map((r) => r.todoId ?? '').filter(Boolean) },
      openPath: `/ops/clients/${record.id}?tab=${left.fees.length ? 'fees' : 'docs'}`,
      rank: 14,
      doneText: left.fees.length ? '남은 받을 돈을 뺐어요 — 무엇을 뺐는지는 활동 기록에 있어요' : reqs ? '서류 요청을 끝냈어요' : '시작 전으로 돌렸어요',
      noText: '계속 챙길게요 — 날짜가 되면 보낼 안내에 떠요',
    })
  }

  // 5) 받을 돈 — 받기로 한 날이 지난 돈(조건 대기는 아니다). 업체마다 오래된 둘
  try {
    const funding = fundingFactsOf(record.fundingApplications)
    const late = live
      // D-1019 매달 받는 돈은 며칠 틈을 두고 · 여러 달 밀려도 한 줄로
      .filter((f) => feeStateOf(f, today, funding) === 'overdue' && !quietMonth(f, today) && !laterOfSameMonthly(f, record.fees))
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      // D-1059 '보낼 안내' 에서 [보냈어요] 한 지 이레 안이면 같은 돈을 또 묻지 않는다(그 뒤 아직이면 다시)
      .filter((f) => {
        const told = feeToldOn(record, f)
        return !told || daysBetween(told, today) >= 7
      })
      .slice(0, 2)
    for (const f of late) {
      const days = daysBetween(f.dueDate, today)
      const owed = lateTogether(f, record.fees, today)
      push({
        id: `money:${f.id}@${f.dueDate}`,
        kind: 'money',
        title: `${owed.label || '수금'}${owed.amount ? ` ${won(owed.amount)}` : ''} — 입금 요청 문구를 보낼까요?`,
        why: `받기로 한 날(${md(f.dueDate)})이 ${days}일 지났습니다`,
        yesLabel: '요청 문구 복사',
        noLabel: '나중에',
        effect: { type: 'copy', text: paymentReminderMessage(record, owed.label, owed.amount, owed.count > 1 ? '' : f.dueDate), log: `입금 요청 문구 복사 · ${owed.label || '수금'}` },
        openPath: `/ops/clients/${record.id}?tab=fees`,
        rank: 18,
        doneText: '입금 요청 문구를 복사했습니다 — 카톡에 붙여 보내세요',
      })
    }
  } catch {
    // 돈 계산이 실패해도 다른 결정 거리는 보인다
  }

  // 5b) D-985 업무를 끝냈는데 그 끝을 조건으로 걸어 둔 돈(잔금 · 프로젝트 완료 후 등)이 아직 '조건 대기' — 받을 때인지 묻는다.
  //     맞으면 조건 충족(오늘) → '지금 받을 돈' 으로. 저절로 바꾸지 않는다 · 업체마다 둘까지 · 아니라면 2주 뒤 다시(받을 돈 규칙 D-161)
  try {
    let claims = 0
    for (const c of doneClaimsOf({ ...record, fees: live })) {
      if (claims >= 2) break
      const f = c.fee
      const names = c.done.map(serviceName).filter((n): n is string => !!n)
      const what = names.length > 2 ? `${names.slice(0, 2).join(' · ')} 외 ${names.length - 2}개` : names.join(' · ')
      const funding = !!f.conditionKind?.startsWith('funding_')
      // 5천만 · 1억 이상일 때만 받기로 한 돈은 그 금액을 묻는 말 · 단추에 같이 — '들어왔나요?' 에 [네] 하면 3천만 원이 들어온 날에도 청구가 됐다
      const over = f.conditionKind === 'funding_50m' ? '5천만원' : f.conditionKind === 'funding_100m' ? '1억원' : ''
      // 이미 답한 것은 세지 않는다 — 앞의 둘에 답하면 셋째가 이어서 나온다
      if (push({
        id: `claim:${f.id}@${c.at}`,
        kind: 'money',
        title: `${f.label || '대금'}${f.amount ? ` ${won(f.amount)}` : ''} — ${over ? `정책자금이 ${over} 이상 들어왔나요?` : funding ? '정책자금이 들어왔나요?' : '받을 때가 됐나요?'}`,
        why: `${f.serviceKey || funding ? `${what ? `${what} ` : ''}업무를 끝냈어요` : `진행한 업무를 모두 끝냈어요${what ? `(${what})` : ''}`}${c.at ? ` · ${md(c.at)}` : ''} · 받는 조건: ${conditionText(f) || '조건'}`,
        yesLabel: over ? `네, ${over} 이상이에요` : funding ? '네, 들어왔어요' : '네, 받을 때예요',
        noLabel: '아직이에요',
        effect: { type: 'fee-claim', feeId: f.id, on: f.conditionKind ?? null },
        openPath: `/ops/clients/${record.id}?tab=fees`,
        // 받기로 한 날이 지난 돈(18) 다음 — 늦은 돈이 위
        rank: 19,
        // D-986 조건을 채운 돈은 오늘 '보낼 안내' 에 청구 문구로 뜬다(복사만 · 보내는 것은 사람)
        doneText: "'지금 받을 돈' 으로 옮겼어요 — 청구 문구는 오늘 '보낼 안내' 에 · 들어오면 수금 탭에서 [입금 확인]",
        noText: '그대로 두었어요 — 2주 뒤에 다시 물어요',
      })) claims += 1
    }
  } catch {
    // 돈 계산이 실패해도 다른 결정 거리는 보인다
  }

  // 5c) D-1032 신청한 뒤 — 냈는지 · 결과가 나왔는지 · 돈이 들어왔는지(업체마다 오래 기다린 둘). 답해야 성공보수 · 고객 보고까지 이어진다
  try {
    let asks = 0
    for (const q of applyAsks(record, today)) {
      if (asks >= 2) break
      let shown: boolean
      const a = q.app
      const full = a.programName || '신청 건'
      const name = full.length > 30 ? `${full.slice(0, 30)}…` : full
      const path = `/ops/clients/${encodeURIComponent(record.id)}?tab=funding`
      // D-1080 정책자금은 못 냈어도 그만두는 것이 아니다 — 중진공은 다음 달 초에, 여는 날만 있는 자금은 예산이 남아 있는 동안
      const openOnly = q.kind === 'submit' && !a.applyDueDate
      if (q.kind === 'round') {
        shown = push({
          id: `apply:round:${a.id}@${q.on}`,
          kind: 'apply',
          title: `'${name}' — ${Number(q.on.slice(5, 7))}월 신청에 낼까요?`,
          why: '중진공은 매월 초에 신청을 받아요 — 이번 달 날짜는 중진공 누리집에서 확인하세요',
          yesLabel: '낼게요 — 날짜 적기',
          noLabel: '이번 달은 안 내요',
          effect: { type: 'apply', ask: 'round', appId: a.id },
          yesPath: path,
          openPath: path,
          rank: 14,
          doneText: '신청하는 날을 적어 두면 그날 챙겨요',
          noText: '다음 달 초에 다시 물어요',
        })
      } else if (q.kind === 'submit') {
        shown = push({
          id: `apply:submit:${a.id}@${q.on}`,
          kind: 'apply',
          title: `'${name}' 신청서를 냈나요?`,
          why: openOnly ? `${md(q.on)}부터 신청을 받고 있는데 아직 준비 중으로 있어요 — 예산이 다 쓰이면 닫혀요` : `신청 마감(${md(q.on)})이 ${q.days}일 지났는데 아직 준비 중으로 있어요`,
          yesLabel: '냈어요',
          noLabel: openOnly ? '아직이에요' : a.fund ? '못 냈어요 — 다음에' : '안 냈어요',
          effect: { type: 'apply', ask: 'submit', appId: a.id },
          openPath: path,
          rank: 14,
          doneText: openOnly ? `접수로 적었어요(접수일은 ${md(q.on)}로 — 다르면 신청 건에서 고쳐 주세요)` : `접수로 적었어요(접수일은 마감일 ${md(q.on)}로) — 결과가 나올 때쯤 다시 물어요`,
          noText: openOnly ? '그대로 두었어요 — 2주 뒤에 다시 물어요' : a.fund ? '준비 중으로 두었어요 — 다음 달 초에 다시 물어요' : '신청 안 함으로 적었어요 — 신청 건에서 언제든 바꿀 수 있어요',
        })
      } else if (q.kind === 'result') {
        shown = push({
          id: `apply:result:${a.id}@${q.on}`,
          kind: 'apply',
          title: `'${name}' 결과가 나왔나요?`,
          why: a.resultDueDate ? (q.days > 0 ? `결과 발표일(${md(q.on)})이 ${q.days}일 지났어요` : '오늘이 결과 발표일이에요') : `접수한 지 ${q.days}일 됐어요 · 발표일은 안 적혀 있어요`,
          yesLabel: '결과 적기',
          noLabel: '아직이에요',
          effect: { type: 'apply', ask: 'result', appId: a.id, result: '' },
          choices: [
            { value: 'selected', label: '선정 · 승인됐어요' },
            { value: 'rejected', label: '안 됐어요' },
          ],
          choiceLabel: '결과는',
          choicePrompt: '결과 고르기',
          openPath: path,
          rank: 16,
          doneText: '결과를 적었어요 — 신청 건에서 금액 · 고객에게 알리는 글까지 이어서 할 수 있어요',
          noText: '그대로 두었어요 — 2주 뒤에 다시 물어요',
        })
      } else if (q.kind === 'agree') {
        shown = push({
          id: `apply:agree:${a.id}@${q.on}`,
          kind: 'apply',
          title: `'${name}' 협약을 맺었나요?`,
          why: q.days > 0 ? `협약 마감(${md(q.on)})이 ${q.days}일 지났어요 — 늦으면 선정이 취소되는 사업이 많아요` : '오늘이 협약 마감이에요 — 늦으면 선정이 취소되는 사업이 많아요',
          yesLabel: '맺었어요',
          noLabel: '아직이에요',
          effect: { type: 'apply', ask: 'agree', appId: a.id },
          openPath: path,
          rank: 13,
          doneText: '협약을 맺은 것으로 적었어요 — 사업기간 · 결과보고 날짜를 이어서 챙겨요',
          noText: '그대로 두었어요 — 2주 뒤에 다시 물어요',
        })
      } else if (q.kind === 'closed') {
        shown = push({
          id: `apply:closed:${a.id}@${q.on}`,
          kind: 'apply',
          title: `'${name}' 결과보고 · 정산까지 끝났나요?`,
          why: q.days > 0 ? `내는 날(${md(q.on)})이 ${q.days}일 지났어요` : '오늘까지 내는 날이에요',
          yesLabel: '끝났어요',
          noLabel: '아직이에요',
          effect: { type: 'apply', ask: 'closed', appId: a.id },
          openPath: path,
          rank: 13,
          doneText: '이 사업은 마친 것으로 적었어요 — 다음에 이어서 낼 사업을 같이 볼 때예요',
          noText: '그대로 두었어요 — 2주 뒤에 다시 물어요',
        })
      } else if (q.kind === 'dates') {
        const ended = !!a.after?.endOn
        shown = push({
          id: `apply:dates:${a.id}@${q.on}`,
          kind: 'apply',
          title: ended ? `'${name}' 결과보고는 언제까지인가요?` : `'${name}' 사업기간이 언제 끝나나요?`,
          why: ended ? `사업기간이 ${md(q.on)}에 끝났어요 — 협약서에서 결과보고 · 정산 날짜를 적어 두세요` : `선정된 지 ${q.days}일 됐어요 — 협약서를 보고 적어 두면 결과보고 · 정산을 제때 챙겨 드려요`,
          yesLabel: '날짜 적기',
          noLabel: '나중에',
          effect: { type: 'apply', ask: 'dates', appId: a.id },
          yesPath: `${path}&after=${a.id}`,
          openPath: `${path}&after=${a.id}`,
          rank: 20,
          doneText: '신청 건의 [선정된 뒤] 에 날짜를 적어 주세요',
          noText: '그대로 두었어요 — 2주 뒤에 다시 물어요',
        })
      } else {
        const amount = typeof a.approvedAmount === 'number' && a.approvedAmount > 0 ? a.approvedAmount : null
        const after = amount ? withApplyExecuted(record, a.id, amount, today) : null
        const claim = after ? (after.feeUnlocked ? fundingClaimText(feeFamily(after.record.fees, a.successFeeId).filter((f) => !f.receivedAt)) : fundingClaimText(newFundingClaims(record, after.record))) : ''
        shown = push({
          id: `apply:paid:${a.id}@${q.on}`,
          kind: 'apply',
          title: `'${name}' 돈이 들어왔나요?`,
          why: `선정 · 승인된 지 ${q.days}일 됐어요${amount ? ` · 확정 금액 ${won(amount)}` : ' · 확정 금액은 안 적혀 있어요'}`,
          yesLabel: amount ? `${won(amount)} 다 들어왔어요` : '들어왔어요 — 금액 적기',
          noLabel: '아직이에요',
          effect: { type: 'apply', ask: 'paid', appId: a.id, amount },
          ...(amount ? {} : { yesPath: path }),
          openPath: path,
          ...(amount ? { openLabel: '금액 · 날짜가 달라요' } : {}),
          rank: 17,
          doneText: claim ? `들어온 돈을 적었어요 · ${claim}` : '들어온 돈을 적었어요',
          noText: '그대로 두었어요 — 2주 뒤에 다시 물어요',
        })
      }
      if (shown) asks += 1
    }
  } catch {
    // 신청 건 계산이 실패해도 다른 결정 거리는 보인다
  }

  // 5d) D-1107 채용 · 정규직 전환 · 육아휴직 계획 — 때가 되면 신청했는지 · 그달이 지나면 뽑으셨는지(업체마다 급한 둘)
  try {
    let asks = 0
    for (const q of planAsks(record, today)) {
      if (asks >= 2) break
      const p = q.plan
      const info = planInfo(p.kind)
      const path = `/ops/clients/${encodeURIComponent(record.id)}?hire=${encodeURIComponent(p.id)}`
      const at = p.when ? `${planWhenText(p.when, today)} ` : ''
      const common = { kind: 'hire' as const, openPath: path, openLabel: '계획 보기', effect: { type: 'hire' as const, planId: p.id, ask: q.kind } }
      const shown =
        q.kind === 'still' && p.recheck
          ? push({
              ...common,
              id: planAskId(q, today),
              title: p.recheck.maybe ? `${planTitle(p, today)} — 이 계획이 맞나요?` : `${planTitle(p, today)} — 계획이 그대로인가요?`,
              why: `${md(p.recheck.on)}에 이렇게 들었어요: “${p.recheck.said}” — 확인하기 전에는 고객 안내를 보내자고 하지 않아요`,
              yesLabel: p.recheck.maybe ? '네, 맞아요' : '네, 그대로예요',
              noLabel: p.recheck.maybe ? '계획이 아니에요' : '안 하기로 했어요',
              openLabel: '계획 고치기',
              rank: 12,
              doneText: '확인했어요 — 때가 되면 챙길 것을 알려 드려요',
              noText: '남은 계획에서 뺐어요',
            })
          : q.kind === 'done'
          ? push({
              ...common,
              id: planAskId(q, today),
              title: p.toldDoneOn ? `${planWhat(p)} — ${info.dayLabel}이 언제인가요?` : `${at}${planWhat(p)} — ${info.ask}`,
              why: p.toldDoneOn ? `이미 하셨다고 들었어요 — ${p.kind === 'youth' ? '뽑은 날을 알아야 신청 기한을 챙겨요' : '날짜를 적으면 그 뒤에 챙길 것을 알려 드려요'}` : `${planWhenText(p.when, today)}에 하신다고 들은 계획이에요 — ${p.kind === 'youth' ? '뽑은 날을 알아야 신청 기한을 챙겨요' : '그대로 하셨는지 · 미뤄졌는지 확인해 주세요'}`,
              yesLabel: p.toldDoneOn ? '날짜 적기' : `네, ${info.did} — 날짜 적기`,
              noLabel: p.toldDoneOn ? '아직 안 하셨어요' : '아직이에요',
              yesPath: path,
              rank: 15,
              noText: p.toldDoneOn ? '아직인 계획으로 되돌렸어요 — 때가 되면 챙길 것을 알려 드려요' : '그대로 두었어요 — 2주 뒤에 다시 물어요(미뤄졌으면 계획에서 때를 고쳐 주세요)',
            })
          : q.kind === 'apply'
            ? push({
                ...common,
                id: planAskId(q, today),
                title: `${p.status === 'done' ? `${planWhenText(p.doneOn ?? '', today)}에 뽑은 ${planWhat(p).replace(/ 채용$/, '')}` : `${at}${planWhat(p)}`} — ${info.programName} 참여 신청은 하셨나요?`,
                why: q.until
                  ? `아직이면 ${md(q.until)}까지예요 — 뽑은 날부터 석 달${q.guess ? '(지난해 기준 · 올해 지침으로 확인)' : ''}`
                  : p.kind === 'convert'
                    ? '먼저 바꾸면 받을 수 없어요 — 승인을 받은 뒤 바꿔야 해요'
                    : p.kind === 'youth'
                      ? '승인받은 뒤 뽑는 것이 원칙이에요 — 신청은 회사가 고용24에서 직접 해요'
                      : '먼저 출근하면 받기 어려워요 — 뽑기 전에 신청 · 약정부터예요',
                yesLabel: '네, 신청했어요',
                noLabel: '아직이에요',
                rank: q.until && daysBetween(today, q.until) <= 14 ? 8 : 15,
                doneText: '신청한 것으로 적었어요',
                noText: '그대로 두었어요 — 2주 뒤에 다시 물어요',
              })
            : push({
                ...common,
                id: planAskId(q, today),
                title: `${planTitle(p, today).replace(' · 때는 아직', '')} — 언제쯤인지 정해졌나요?`,
                why: `${planWhat(p)} 이야기를 들은 지 한 달이 넘었어요 — 때를 알면 그 전에 챙길 것을 알려 드려요`,
                yesLabel: '네 — 때 적기',
                noLabel: '아직이에요',
                yesPath: path,
                rank: 24,
                noText: '그대로 두었어요 — 다음 달에 다시 물어요',
              })
      if (shown) asks += 1
    }
  } catch {
    // 계획 계산이 실패해도 다른 결정 거리는 보인다
  }

  // 5e) D-1110 인증을 다시 신청하셨는지 · 특허 연차료를 내셨는지 — 알려 드린 뒤에만
  for (const q of keepAsks(record, today).slice(0, 2)) {
    push({
      id: q.id,
      kind: 'doc',
      title: q.title,
      why: q.why,
      yesLabel: q.yes,
      noLabel: '아직이에요',
      effect: { type: 'keep', dueId: q.due.id },
      openPath: `/ops/clients/${encodeURIComponent(record.id)}?keep=1`,
      openLabel: '인증 · 특허 보기',
      rank: q.due.by <= addDaysLocal(today, 14) ? 9 : 22,
      doneText: q.due.year ? '냈다고 적었어요 — 다음 해 몫을 챙길게요' : '신청하신 것으로 적었어요 — 끝나는 날이 지나면 새 증서를 부탁해요',
      noText: '그대로 두었어요 — 2주 뒤에 다시 물어요',
    })
  }

  // 5f) D-1120 전문가에게 넘긴 일 — 받기로 한 날이 지났거나 오래 소식이 없다(복사하면 여쭌 날이 남아 한동안 조용하다)
  let handedN = 0
  for (const q of handedAsks(record, today)) {
    // 업체마다 둘까지 — 이미 답한 것은 세지 않는다(둘에 [아직 괜찮아요] 를 눌러도 셋째가 나온다)
    if (handedN >= 2) break
    const asked = push({
      id: q.id,
      kind: 'handed',
      title: q.title,
      why: q.why,
      yesLabel: '여쭤볼 글 복사',
      noLabel: '아직 괜찮아요',
      effect: { type: 'copy', text: q.text, log: `${q.work.what} · ${expertCall(q.work)} 진행 여쭙는 글 복사`, handedId: q.work.id },
      openPath: `/ops/clients/${encodeURIComponent(record.id)}?handed=${encodeURIComponent(q.work.id)}`,
      openLabel: '소식 적기',
      rank: q.work.due ? 14 : 21,
      doneText: '복사했어요 — 카톡이나 문자에 붙여 보내세요',
      noText: '그대로 두었어요 — 2주 뒤에 다시 물어요',
    })
    if (asked) handedN += 1
  }

  // 5g) D-1123 회사 정보를 여쭌 지 사흘 — 답장을 넣을 곳으로(남은 것만 처음 번호 그대로 다시 여쭐 글도)
  const facts = factsWaiting(record, today)
  if (facts) {
    push({
      id: `ask:${facts.asked.id.split('@')[0]}`,
      kind: 'doc',
      title: `회사 정보 ${facts.left.length}가지 — 답장이 왔나요?`,
      why: `${Number(facts.asked.last.slice(5, 7))}/${Number(facts.asked.last.slice(8, 10))}에 여쭸어요 · 아직 빈 칸 ${facts.left
        .slice(0, 3)
        .map((x) => x.label)
        .join(' · ')}${facts.left.length > 3 ? ` 외 ${facts.left.length - 3}가지` : ''}`,
      yesLabel: '다시 여쭤볼 글 복사',
      noLabel: '아직 괜찮아요',
      effect: { type: 'copy', text: askFactsText(record, facts.left, { today, again: true }), log: '회사 정보 다시 여쭙는 글 복사' },
      openPath: `/ops/clients/${encodeURIComponent(record.id)}?facts=1`,
      openLabel: '답장 넣기',
      rank: 23,
      doneText: '복사했어요 — 카톡이나 문자에 붙여 보내세요',
      noText: '그대로 두었어요 — 2주 뒤에 다시 물어요',
    })
  }

  // 5g-2) D-1138 만날 날을 여쭌 지 이틀 — 고르신 때를 누를 곳으로(다 지났으면 바로 · 세 번 여쭸으면 전화로)
  //      [아직] 이면 사흘 뒤 다시 묻는다(영영 아님) · 여쭌 때가 모두 지난 것은 다른 일이라 따로 묻는다
  const slots = slotsDue(record, today, minutesNow(nowDate()))
  const slotsId = slots ? slotsAskId(slots, answered, today) : ''
  if (slots && slotsId) {
    const when = `${Number(slots.asked.last.slice(5, 7))}/${Number(slots.asked.last.slice(8))}`
    push({
      id: slotsId,
      kind: 'next',
      title: slots.left ? `만날 날 답이 왔나요? — ${when}에 여쭸어요` : `${when}에 여쭌 날이 모두 지났어요 — 다시 여쭐까요?`,
      why: slots.call ? `${slots.asked.times}번 여쭸는데 답이 없어요 · 글보다 전화가 빨라요` : `여쭌 때 ${slots.asked.slots.map(slotText).join(' · ')}`,
      yesLabel: slots.left ? '고르신 날 적기' : '다시 여쭙기',
      noLabel: '아직 괜찮아요',
      // 답은 창에서 적는다(yesPath)
      effect: { type: 'next', text: record.nextAction, date: record.nextActionDueDate },
      yesPath: `/ops/clients/${encodeURIComponent(record.id)}?slots=1`,
      openPath: `/ops/clients/${encodeURIComponent(record.id)}?slots=1`,
      openLabel: '여쭌 날 보기',
      rank: 20,
      noText: slots.left ? '그대로 두었어요 — 사흘 뒤에 다시 물어요' : '그대로 두었어요',
    })
  }

  // 5h) D-1133 네 번 부탁해도 안 온 서류 — 같은 글을 또 보내는 대신 어떻게 할지
  for (const req of openRequests(record).filter((r) => isStuck(record, r)).slice(0, 2)) {
    const p = requestProgress(record, req, today)
    // 올리신 서류를 우리가 아직 안 넣었거나 · 주시기로 한 날이 남았거나 · 부탁드린 지 사흘이 안 됐으면 아직 묻지 않는다
    if (!p.pending.length || p.due || p.waitingDays < 3 || waitingUploads(record.id) > 0) continue
    const names = p.pending.map((x) => x.item.label)
    push({
      id: stuckKey(req),
      kind: 'doc',
      title: `${names[0]}${names.length > 1 ? ` 외 ${names.length - 1}가지` : ''} — ${timesAsked(req)}번 다시 부탁했는데 아직이에요. 계속 기다릴까요?`,
      why: `처음 부탁한 지 ${daysBetween(req.sentAt, today)}일 · 글보다 전화로 여쭤보는 편이 빨라요. 없어도 되는 서류면 빼 두세요`,
      yesLabel: '더 기다릴게요',
      noLabel: '안 받기로',
      effect: { type: 'doc-stuck', reqId: req.id },
      openPath: `/ops/clients/${encodeURIComponent(record.id)}?tab=docs`,
      openLabel: '요청한 서류 보기',
      rank: 16,
      doneText: '그대로 기다려요 — 때가 되면 한 번 더 부탁할 글을 내밀게요',
      noText: '이 서류는 더 부탁하지 않아요 — 서류함 요청 목록에서 되돌릴 수 있어요',
    })
  }

  // 6) 밀린 업무 — 진행 중 · 고객 대기인데 기한이 일주일 넘게 지남 → 2주 뒤로 다시 잡기
  for (const meta of SERVICES) {
    const st = record.services[meta.key]
    if (!st || !(st.status === 'in_progress' || st.status === 'waiting_client') || !isYmd(st.dueDate)) continue
    const over = daysBetween(st.dueDate, today)
    // D-1126 계약할 때 잡은 날이 지났으면 일주일을 기다리지 않고 바로 — 새 날짜를 잡아야 먼저 알릴 수 있다
    const told = contractStageOf(record.status) === 'signed' && !leftAs(record) && overPromised(record, meta.key, today)
    if (over < (told ? 1 : 7)) continue
    const date = weekdayOnOrAfter(addDaysLocal(today, 14))
    push({
      id: `stale:${meta.key}@${st.dueDate}`,
      kind: 'stale',
      title: `${meta.shortLabel} 기한을 ${friendlyDate(date)}로 다시 잡을까요?`,
      why: `기한(${md(st.dueDate)})이 ${over}일 지났는데 아직 ${st.status === 'waiting_client' ? '고객 대기' : '진행 중'}입니다${told ? ` · ${toldWord(record, meta.key, md)}` : ''}`,
      yesLabel: '2주 뒤로 다시 잡기',
      noLabel: '그대로',
      effect: { type: 'due', serviceKey: meta.key, date },
      openPath: `/ops/clients/${record.id}?tab=work&svc=${meta.key}`,
      rank: 25,
      doneText: `기한을 ${md(date)}로 다시 잡았습니다${told && st.status === 'in_progress' ? " — 고객에게 알릴 글이 '보낼 안내' 에 떠요" : ''}`,
    })
  }

  // 7) 다음 약속 — 없거나 일주일 넘게 지남(보류 · 이탈은 '다시 연락' 이 맡는다)
  if (stage !== 'hold' && stage !== 'lost') {
    const text = record.nextAction.trim()
    if (text && isYmd(record.nextActionDueDate) && daysBetween(record.nextActionDueDate, today) >= 7) {
      const late = daysBetween(record.nextActionDueDate, today)
      const date = weekdayOnOrAfter(addDaysLocal(today, 3))
      push({
        id: `next:late:${sig(`${text}@${record.nextActionDueDate}`)}`,
        kind: 'next',
        title: `'${text}' — ${friendlyDate(date)}로 다시 잡을까요?`,
        why: `다음 약속 날짜(${md(record.nextActionDueDate)})가 ${late}일 지났습니다`,
        yesLabel: '다시 잡기',
        noLabel: '그대로',
        effect: { type: 'next', text, date },
        // D-1007 이미 다녀왔는데 적지 않은 약속일 수 있다 — 다시 잡기만 묻지 않고 결과를 남기는 길도
        openPath: apptPath(record.id),
        openLabel: '이미 했어요 · 취소됐어요',
        rank: 28,
        doneText: `다음 약속을 ${md(date)}로 다시 잡았습니다`,
      })
    } else if (!text && !record.nextActionDueDate && today >= askNextFrom(record) && !noNextQuiet(record.decided, today) && !slotsWaiting(record, today)) {
      const suggest = nextSuggestions(record)[0] ?? '진행 상황 확인 통화'
      const what = contracted && suggest === '진행 상황 보고' ? '진행 상황 보고 통화' : suggest
      // 여러 곳에 [잡기] 를 이어 눌러도 통화가 한 날에 몰리지 않게 업체마다 이레 ~ 열하루 뒤로
      const date = weekdayOnOrAfter(addDaysLocal(today, 7 + (parseInt(sig(record.id), 36) % 5)))
      push({
        // 답한 날부터 30일은 묻지 않는다(noNextQuiet) — 열쇠는 예전처럼 달마다
        id: `next:empty:${today.slice(0, 7)}`,
        kind: 'next',
        title: `다음 약속이 없어요 — '${what}' ${friendlyDate(date)}로 잡을까요?`,
        why: contracted ? '계약 고객인데 다음에 할 일이 비어 있습니다' : '잠재고객인데 다음에 할 일이 비어 있습니다',
        yesLabel: '잡기',
        noLabel: '안 잡음',
        effect: { type: 'next', text: what, date },
        // D-1138 날을 내가 정하기 전에 고객께 먼저 여쭐 수도 있다
        openPath: `/ops/clients/${encodeURIComponent(record.id)}?slots=1`,
        openLabel: '만날 날 여쭙기',
        rank: 50,
        doneText: `다음 약속을 잡았습니다 — ${md(date)}`,
      })
    }
  }

  // 8) 다시 연락 — 연락한 적 없는 · 이탈한 · 반년 넘게 조용한 잠재고객만(D-1026 — 그 밖은 오늘 '보낼 안내' 가 하루 세 곳씩 맡는다 · 계약 고객은 '안부 챙길 계약 고객')
  //    업무 일기를 못 봤으면 묻지 않는다 — 어제 통화한 곳을 '연락한 날이 없어요' 라고 하지 않게
  if (touch && !contracted && stage !== 'contracted') {
    try {
      const rc = recontactOf(record, today, '', touch.get(record.id))
      if (rc && againBoardOnly(rc)) {
        push({
          // 마지막 연락한 날로 — 저장만 해도 바뀌는 날(updatedAt)로 세면 다른 질문에 답할 때마다 새로 물었다(D-161)
          id: `followup:${rc.why}:${rc.last}`,
          kind: 'followup',
          title: `${rc.why === 'never' ? `등록한 지 ${rc.days}일 — 한번 인사드려 볼까요?` : `마지막 연락 ${rc.days}일 전 — 안부를 물어볼까요?`}`,
          why: rc.said ? `말씀하신 것 · ${rc.said}` : rc.why === 'lost' ? '이탈로 둔 곳' : rc.why === 'never' ? '연락한 기록이 없어요' : '반년 넘게 조용한 곳',
          yesLabel: '연락 문구 복사',
          noLabel: '안 함',
          effect: { type: 'copy', text: rc.text, log: '다시 연락 문구 복사' },
          openPath: `/sales/meeting?client=${record.id}`,
          rank: 45,
          doneText: '연락 문구를 복사했습니다 — 카톡에 붙여 보내세요',
        })
      }
    } catch {
      // 영업 신호가 실패해도 멈추지 않는다
    }
  }

  // 9) D-183: 서류함 정리 — 기타 칸 파일 옮기기 · 겹친 서류 최신 것만
  try {
    const shelf = docShelfSummary(record, today, new Set())
    const metas = allDocumentMetas(record)
    const labelOf = (k: string) => metas.find((m) => m.key === k)?.label ?? k
    const docsPath = `/ops/clients/${record.id}?tab=docs`
    for (const key of shelf.other.slice(0, 3)) {
      const fileName = record.documents[key]?.fileName || '파일'
      const sug = otherCellSuggestion(record, key)
      if (sug) {
        push({
          id: `shelf:move:${sig(`${key}@${fileName}>${sug.value}`)}`,
          kind: 'shelf',
          title: `'${fileName}' — '${sug.label}' 칸으로 옮길까요?`,
          why: `파일 이름으로 보면 ${sug.label}입니다 · 지금은 '${OTHER_DOC_LABEL}' 칸에 있어요`,
          yesLabel: '옮기기',
          noLabel: '그대로 둠',
          effect: { type: 'shelf-move', fromKey: key, to: sug.value },
          openPath: docsPath,
          rank: 34,
          doneText: `'${sug.label}' 칸으로 옮겼습니다`,
        })
      } else {
        push({
          id: `shelf:pick:${sig(`${key}@${fileName}`)}`,
          kind: 'shelf',
          title: `'${fileName}' — 무슨 서류인가요?`,
          why: `제목을 읽지 못해 '${OTHER_DOC_LABEL}' 칸에 두었어요 — 고르면 그 칸으로 옮깁니다`,
          yesLabel: '이 칸으로 옮기기',
          noLabel: '그대로 둠',
          effect: { type: 'shelf-move', fromKey: key, to: '' },
          choices: moveTargets(record, key).map((t) => ({ value: t.value, label: t.kind === 'new' ? `${t.label} (새 칸)` : t.label })),
          openPath: docsPath,
          rank: 36,
          doneText: '그 칸으로 옮겼습니다',
        })
      }
    }
    for (const g of shelf.dupGroups.slice(0, 2)) {
      const keep = newestOf(record, g)
      const st = record.documents[keep]
      const base = labelOf(g[0]).replace(/\s*\(\d+\)$/, '')
      push({
        id: `shelf:dup:${sig(g.map((k) => `${k}@${record.documents[k]?.fileName ?? ''}`).join(','))}`,
        kind: 'shelf',
        title: `${base} ${g.length}개가 겹쳐 있어요 — 최신 것만 남길까요?`,
        why: `남길 것: ${st?.fileName || labelOf(keep)}${st?.issuedAt ? ` (발급 ${st.issuedAt})` : ''} · 나머지는 서류함에서만 빠지고 파일은 보관함에 남아요`,
        yesLabel: '최신 것만 남기기',
        noLabel: '다 둠',
        effect: { type: 'shelf-dedupe', keys: g, keep },
        rows: g.map((k) => ({ label: labelOf(k), value: record.documents[k]?.fileName || '-', note: [k === keep ? '남김' : '서류함에서 뺌', record.documents[k]?.issuedAt ? `발급 ${record.documents[k]?.issuedAt}` : ''].filter(Boolean).join(' · ') })),
        openPath: docsPath,
        rank: 38,
        doneText: `${base} — 최신 것만 남겼습니다`,
      })
    }
  } catch {
    // 서류함 계산이 실패해도 다른 결정 거리는 보인다
  }

  // 10) D-183: 서류에서 바로 넣은 중요한 값 — 한 번 더(지금 값이 그때 넣은 값 그대로인 것만)
  for (const log of (record.docUploads ?? []).slice(0, 2)) {
    const items = log.entered.filter((e) => {
      if (!isImportantFactKey(e.key) || !e.value) return false
      const cur = readFact(record, e.key)
      // D-492 사람이 이미 '맞아요' 한 값(중요 번호 확인 카드 등)은 다시 묻지 않는다
      return !!cur && cur.value !== '' && !record.factMeta?.[e.key]?.byPerson && sameFactValue(factDef(e.key), cur.value, e.value)
    })
    if (items.length === 0) continue
    push({
      id: `autofill:${log.id}`,
      kind: 'autofill',
      title: `서류에서 읽어 바로 넣은 값 ${items.length}개 — 맞나요?`,
      why: `${items.slice(0, 3).map((e) => `${e.label} ${e.display}`).join(' · ')}${items.length > 3 ? ` 외 ${items.length - 3}개` : ''}`,
      yesLabel: '모두 맞아요',
      noLabel: '하나씩 다시 볼게요',
      effect: { type: 'recheck', logId: log.id, items: items.map((e) => ({ key: e.key, value: e.value ?? '' })) },
      rows: items.map((e) => ({ label: e.label, value: e.display, note: e.fileName })),
      openPath: `/ops/clients/${record.id}?tab=smart`,
      rank: 32,
      doneText: '바로 넣은 값을 확인했습니다',
      noText: `${items.length}개를 '확인할 정보' 로 돌렸습니다 — 하나씩 맞는지 골라 주세요`,
    })
  }

  // 11) D-303: 주주명부에서 관계를 몰라 '기타' 로 둔 주주 — 배우자 · 자녀면 증여 · 상속 · 가업승계 계산이 달라져 하나씩 골라 받는다
  if (usable('tax')) {
    const reg = record.shareholderRegister ?? []
    const total = reg.reduce((a, h) => a + (h.shares > 0 ? h.shares : 0), 0)
    for (const h of reg.filter((x) => x.relation === 'other' && x.name.trim() && x.shares > 0).slice(0, 4)) {
      push({
        id: `holder:${h.id}`,
        // 업체 상세 맞춤 추천에도 보이게 '바로 넣은 값' 종류로(사실 확인 칸은 따로 있어 'fact' 는 거기서 빠진다)
        kind: 'autofill',
        title: `주주 ${h.name} 님은 대표와 어떤 관계인가요?`,
        why: `${h.shares.toLocaleString('ko-KR')}주${total > 0 ? `(${Math.round((h.shares / total) * 1000) / 10}%)` : ''} — 배우자 · 자녀면 증여 · 상속 · 가업승계 계산이 달라져요`,
        yesLabel: '이 관계로',
        noLabel: '관계 없음(그대로)',
        effect: { type: 'holder-relation', rowId: h.id, relation: '' },
        choices: HOLDER_CHOICES,
        choiceLabel: '관계',
        choicePrompt: '관계 고르기',
        openPath: `/tools/tax?client=${encodeURIComponent(record.id)}`,
        rank: 36,
        doneText: '주주 관계를 넣었습니다 — 절세 설계가 이 관계로 계산합니다',
        noText: '관계 없음으로 둡니다 — 다시 묻지 않습니다',
      })
    }
  }

  return (closed ? out.filter((d) => d.kind === 'hire' || d.kind === 'handed' || d.effect.type === 'keep' || d.effect.type === 'doc-stuck') : out).sort((a, b) => a.rank - b.rank)
}

/** D-303: 주주 관계 고르기(대표 본인 · 가족 · 임원 · 법인) — '관계 없음' 은 [아니에요] */
const HOLDER_CHOICES: { value: ShareholderRelation; label: string }[] = (['ceo', 'spouse', 'child', 'minor_child', 'parent', 'relative', 'executive', 'corp'] as const).map((value) => ({
  value,
  label: value === 'ceo' ? '대표 본인' : RELATION_LABEL[value],
}))

/** 여러 업체 — 업체마다 위에서 몇 개씩, 급한 것(작은 rank) 먼저 */
export function buildAllDecisions(records: readonly ClientOpsRecord[], today: string, notices: readonly GrantNotice[], usable?: (key: string) => boolean, touch: DecisionTouch = null): Decision[] {
  return records.flatMap((r) => decisionsFor(r, today, notices, usable, touch)).sort((a, b) => a.rank - b.rank || koCompare(a.clientName, b.clientName))
}

/*
 * D-479 오늘 화면은 '결정할 것' 숫자 띠와 목록이 같은 계산을 두 번 했고(업체마다 판정 엔진 전체), 업체 1,000곳이면 몇 초씩 멈췄다.
 * 업체별로 기억한다 — 기록 내용 · 오늘 날짜 · 공고 목록 · 권한이 그대로면 그대로 쓴다(buildDecisions 는 이 넷 + 그 업체의 마지막 연락(D-1026)으로만 정해진다).
 */
const decisionMemo = new Map<string, { rec: ClientOpsRecord; sig: string; ctx: string; list: Decision[] }>()
const memoIds = new WeakMap<object, number>()
let memoSeq = 0
const memoIdOf = (o: object | undefined) => {
  if (!o) return 0
  let id = memoIds.get(o)
  if (id === undefined) {
    id = ++memoSeq
    memoIds.set(o, id)
  }
  return id
}
const touchSig = (touch: DecisionTouch, id: string) => {
  const t = touch?.get(id)
  return touch ? `${t?.last ?? ''}/${t?.open ? 1 : 0}` : '-'
}
const recordSig = (r: ClientOpsRecord) => {
  try {
    return JSON.stringify(r)
  } catch {
    return ''
  }
}
/** 기억해 둔 것으로 바로 낼 수 없는 업체 수(오늘 화면이 바로 계산할지 · 나눠 계산할지 고른다) */
export function missingDecisionCount(records: readonly ClientOpsRecord[], today: string, notices: readonly GrantNotice[], usable?: (key: string) => boolean, touch: DecisionTouch = null): number {
  const ctx = `${today}|${memoIdOf(notices)}|${memoIdOf(usable)}`
  let n = 0
  for (const r of records) {
    const m = decisionMemo.get(r.id)
    if (!m || m.ctx !== `${ctx}|${touchSig(touch, r.id)}`) n++
    else if (m.rec !== r) {
      const sig = recordSig(r)
      if (sig && sig === m.sig) m.rec = r
      else n++
    }
  }
  return n
}

/** budgetMs 동안만 계산해 기억해 둔다 — 남은 업체 수를 돌려준다(0 이면 끝) */
export function warmDecisions(records: readonly ClientOpsRecord[], today: string, notices: readonly GrantNotice[], usable: ((key: string) => boolean) | undefined, budgetMs: number, touch: DecisionTouch = null): number {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now()
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())
  const ctx = `${today}|${memoIdOf(notices)}|${memoIdOf(usable)}`
  let left = 0
  for (const r of records) {
    const m = decisionMemo.get(r.id)
    if (m && m.ctx === `${ctx}|${touchSig(touch, r.id)}` && m.rec === r) continue
    if (now() - t0 >= budgetMs) {
      left++
      continue
    }
    decisionsFor(r, today, notices, usable, touch)
  }
  return left
}

function decisionsFor(r: ClientOpsRecord, today: string, notices: readonly GrantNotice[], usable?: (key: string) => boolean, touch: DecisionTouch = null): Decision[] {
  const ctx = `${today}|${memoIdOf(notices)}|${memoIdOf(usable)}|${touchSig(touch, r.id)}`
  const m = decisionMemo.get(r.id)
  if (m && m.ctx === ctx) {
    if (m.rec === r) return m.list
    const sig = recordSig(r)
    if (sig && sig === m.sig) {
      m.rec = r
      return m.list
    }
  }
  const list = buildDecisions(r, today, notices, usable, touch)
  decisionMemo.set(r.id, { rec: r, sig: recordSig(r), ctx, list })
  return list
}

/**
 * 답을 업체 기록에 적는다 — 기록만 바뀌는 효과(정보 넣기 · 도전 체크)는 여기서 함께.
 * 할 일 만들기 · 문구 복사는 화면이 한다(일기 · 클립보드).
 */
export function withDecisionAnswer(record: ClientOpsRecord, d: Pick<Decision, 'id' | 'effect'>, answer: 'yes' | 'no', notices: readonly GrantNotice[], now: string): ClientOpsRecord {
  let next = record
  if (d.effect.type === 'fact') {
    next = withFactDecisions(next, [{ id: d.effect.pendingId, action: answer === 'yes' ? 'accept' : 'reject' }], now)
  } else if (d.effect.type === 'grant' && answer === 'yes') {
    const notice = notices.find((n) => n.id === (d.effect as { noticeId: string }).noticeId)
    if (notice) next = withGrantChallenge(next, notice).record
  } else if (d.effect.type === 'grant-join' && answer === 'yes') {
    const { noticeId, appId } = d.effect
    const notice = notices.find((n) => n.id === noticeId)
    // 누른 그 순간 다시 본다 — 그 사이 지웠거나 접수한 건이면 그대로
    const app = next.fundingApplications.find((a) => a.id === appId)
    if (notice && app && isSeasonApp(app)) next = withGrantApplication(next, notice, app.id).record
  } else if (d.effect.type === 'next' && answer === 'yes') {
    next = withNextAction(next, d.effect.text, d.effect.date, { at: now })
  } else if (d.effect.type === 'due' && answer === 'yes') {
    if (next.services[d.effect.serviceKey]) next = withService(next, d.effect.serviceKey, { dueDate: d.effect.date })
  } else if (d.effect.type === 'fee-claim' && answer === 'yes') {
    const { feeId, on } = d.effect
    const fee = next.fees.find((f) => f.id === feeId)
    // 누른 그 순간 다시 본다 — 그 사이 입금 · 충족 · 조건을 바꿈(정책자금 · 날짜) · 업무를 다시 엶이면 건드리지 않는다(화면이 '그대로 두었어요' 라고 알린다)
    if (fee && (on === undefined || on === (fee.conditionKind ?? null)) && doneClaimsOf(next).some((c) => c.fee.id === feeId)) {
      next = withFee(next, feeId, { conditionMetAt: localDateOf(now) })
      next = withActivity(next, 'fee_added', `${fee.label || '대금'} · 받을 때가 됨(업무 끝남 — 조건 충족)`, fee.serviceKey, now)
    }
  } else if (d.effect.type === 'left-drop' && answer === 'yes') {
    // 누른 그 순간 다시 본다 — 그 사이 다시 진행하는 업체가 됐으면 돈을 빼지 않고 답도 남기지 않는다
    const after = withLeftDropped(next, { id: d.effect.leftId, feeIds: d.effect.feeIds, reqIds: d.effect.reqIds, works: d.effect.works }, localDateOf(now), now)
    if (after === next) return record
    next = after
  } else if (d.effect.type === 'doc-stuck' && answer === 'no') {
    // 누른 그 순간 아직 안 온 것만 뺀다(그 사이 온 서류는 그대로)
    const { reqId } = d.effect
    const req = (next.docRequests ?? []).find((r) => r.id === reqId)
    if (req) for (const x of requestProgress(next, req, localDateOf(now)).pending) next = withItemOff(next, reqId, x.item.label, 'skip', localDateOf(now))
  } else if (d.effect.type === 'shelf-move' && answer === 'yes' && d.effect.to) {
    next = moveDocTo(next, d.effect.fromKey, d.effect.to)?.record ?? next
  } else if (d.effect.type === 'shelf-dedupe' && answer === 'yes') {
    next = withDedupedShelf(next, d.effect.keys, d.effect.keep)
  } else if (d.effect.type === 'clear-corp-number' && answer === 'yes') {
    next = withFactValue(next, 'corporateNumber', '', { now })
    next = { ...next, factInbox: (next.factInbox ?? []).filter((c) => c.key !== 'corporateNumber') }
  } else if (d.effect.type === 'holder-relation') {
    // 고르지 않고 [맞아요](한꺼번에 등) — 아무것도 바꾸지 않고 답도 남기지 않는다(다시 묻는다)
    const { rowId, relation } = d.effect
    if (answer === 'yes' && !relation) return record
    if (answer === 'yes') next = { ...next, shareholderRegister: next.shareholderRegister.map((h) => (h.id === rowId ? { ...h, relation: relation as ShareholderRelation } : h)) }
  } else if (d.effect.type === 'apply') {
    // 고르지 않은 [결과 적기] · 금액을 모르는 [들어왔어요] 는 아무것도 바꾸지 않고 답도 남기지 않는다
    if (answer === 'yes' && ((d.effect.ask === 'result' && !d.effect.result) || (d.effect.ask === 'paid' && !d.effect.amount))) return record
    const after = withApplyAnswer(next, d.effect, answer, localDateOf(now))
    // 그 사이 다른 곳에서 정리했으면 답도 남기지 않는다(다음 물음을 막지 않게) — [아직이에요] 는 바꾸는 것이 없어 답만 남는다
    if (after === next && d.effect.ask !== 'round' && (answer === 'yes' || (d.effect.ask === 'submit' && !next.fundingApplications.some((a) => a.id === (d.effect as { appId: string }).appId && !!a.fund && !a.applyDueDate)))) return record
    next = after
  } else if (d.effect.type === 'hire') {
    // 때 · 뽑은 날은 창에서 적는다 — 여기서는 '신청했어요' 와 '아직이에요' 만
    if (d.effect.ask === 'still') {
      const after = answer === 'yes' ? withPlanStill(next, d.effect.planId, now) : withPlanOff(next, d.effect.planId, now)
      if (after === next) return record
      next = after
    } else if (answer === 'yes') {
      if (d.effect.ask !== 'apply') return record
      const after = withPlanApplied(next, d.effect.planId, localDateOf(now), now)
      if (after === next) return record
      next = after
    } else if (!(next.hirePlans ?? []).some((p) => p.id === (d.effect as { planId: string }).planId)) return record
    else if (d.effect.ask === 'done') next = withPlanNotYet(next, d.effect.planId, now)
  } else if (d.effect.type === 'recheck' && answer === 'no') {
    next = withRecheckFacts(next, d.effect.items, d.effect.logId, now)
  } else if (d.effect.type === 'recheck' && answer === 'yes') {
    // D-492 '모두 맞아요' — 그 값들을 사실 창고에서 '확인됨' 으로(중요 번호 확인 카드도 따라 사라진다)
    for (const it of d.effect.items) {
      const cur = readFact(next, it.key)
      if (cur && cur.status !== 'missing' && sameFactValue(factDef(it.key), cur.value, it.value)) next = withFactConfirmed(next, it.key, now)
    }
  } else if (d.effect.type === 'copy' && answer === 'yes' && d.effect.log) {
    // 입금 요청은 고객에게 연락한 것(안부와 같은 칸) · 다시 연락은 영업 기록
    next = withActivity(next, d.effect.handedId ? 'service_status' : d.effect.log.startsWith('입금') ? 'care' : 'sales', d.effect.log, null, now)
    if (d.effect.handedId) next = withHandedAsked(next, d.effect.handedId, localDateOf(now), now)
  }
  const decided = { ...(next.decided ?? {}), [d.id]: { a: answer, at: now } }
  // 오래된 답은 300개까지만(기록이 끝없이 커지지 않게)
  const keys = Object.keys(decided)
  if (keys.length > 300) for (const k of keys.sort((x, y) => decided[x].at.localeCompare(decided[y].at)).slice(0, keys.length - 300)) delete decided[k]
  return { ...next, decided }
}

/**
 * D-161: 답 되돌리기 — 그 답이 바꾼 것만 되돌린다(그 사이 다른 답 · 다른 화면에서 고친 것은 그대로).
 *   prev  답하기 직전 기록 · next 답이 만든 기록 · latest 지금 기록
 *   - 답 기록(decided)은 이 결정 하나만 지운다
 *   - 활동 기록은 이 답이 더한 줄만 뺀다
 *   - 업무(services)는 이 답이 바꾼 업무만 되돌린다
 *   - 그 밖의 칸(다음 약속 · 사실 창고 · 신청 건 …)은 이 답이 바꾼 칸만 예전 값으로
 */
export function undoDecision(latest: ClientOpsRecord, prev: ClientOpsRecord, next: ClientOpsRecord, decisionId: string): ClientOpsRecord {
  const out: Record<string, unknown> = { ...latest }
  const L = latest as unknown as Record<string, unknown>
  const P = prev as unknown as Record<string, unknown>
  const N = next as unknown as Record<string, unknown>
  for (const k of new Set([...Object.keys(P), ...Object.keys(N)])) {
    if (k === 'updatedAt' || P[k] === N[k]) continue
    if (k === 'decided') {
      const d = { ...(latest.decided ?? {}) }
      delete d[decisionId]
      if (prev.decided?.[decisionId]) d[decisionId] = prev.decided[decisionId]
      out.decided = d
    } else if (k === 'activity') {
      const added = new Set(next.activity.filter((a) => !prev.activity.some((b) => b.id === a.id)).map((a) => a.id))
      out.activity = latest.activity.filter((a) => !added.has(a.id))
    } else if (k === 'fees') {
      // D-985 이 답이 바꾼 돈만 되돌린다 — 그 사이 같은 업체의 다른 돈이 바뀌어도(다른 기기) 이 줄은 돌아간다 · 그 줄을 또 고쳤으면 그대로
      const before = new Map(prev.fees.map((f) => [f.id, f]))
      const mine = new Map(next.fees.filter((f) => JSON.stringify(before.get(f.id)) !== JSON.stringify(f)).map((f) => [f.id, f]))
      // D-1040 이 답이 뺀 돈은 있던 자리에 되살린다
      const gone = prev.fees.filter((f) => !next.fees.some((x) => x.id === f.id) && !latest.fees.some((x) => x.id === f.id))
      const kept = latest.fees.map((f) => {
        const n = mine.get(f.id)
        const p = before.get(f.id)
        return n && p && JSON.stringify(f) === JSON.stringify(n) ? p : f
      })
      const at = new Map(prev.fees.map((f, i) => [f.id, i]))
      out.fees = gone.length ? [...kept, ...gone].sort((a, b) => (at.get(a.id) ?? 9999) - (at.get(b.id) ?? 9999)) : kept
    } else if (k === 'fundingApplications') {
      // D-1032 이 답이 바꾼 신청 건만 — 그 사이 같은 업체의 다른 건을 고쳤어도 이 건은 돌아간다 · 이 건을 또 고쳤으면 그대로
      const before = new Map(prev.fundingApplications.map((f) => [f.id, f]))
      const mine = new Map(next.fundingApplications.filter((f) => JSON.stringify(before.get(f.id)) !== JSON.stringify(f)).map((f) => [f.id, f]))
      const gone = prev.fundingApplications.filter((f) => !next.fundingApplications.some((x) => x.id === f.id) && !latest.fundingApplications.some((x) => x.id === f.id))
      out.fundingApplications = [
        ...latest.fundingApplications.flatMap((f) => {
          const n = mine.get(f.id)
          if (!n || JSON.stringify(f) !== JSON.stringify(n)) return [f]
          const p = before.get(f.id)
          return p ? [p] : []
        }),
        ...gone,
      ]
    } else if (k === 'services') {
      const svc = { ...latest.services }
      for (const key of Object.keys(next.services) as ServiceKey[]) {
        const a = latest.services[key]
        const b = next.services[key]
        // 저장하면서 칸이 다듬어질 수 있어 사람이 보는 값(상태 · 기한 · 다음 단계 · 메모)만 비교한다
        const same = !!a && !!b && a.status === b.status && a.dueDate === b.dueDate && a.nextStep === b.nextStep && a.note === b.note && JSON.stringify(a.steps ?? []) === JSON.stringify(b.steps ?? [])
        if (prev.services[key] !== b && same) svc[key] = prev.services[key]
      }
      out.services = svc
    } else {
      // 그 사이 다른 데서 이 칸을 또 고쳤으면 그대로 둔다(남이 고친 것을 덮지 않게)
      out[k] = L[k] === N[k] || JSON.stringify(L[k]) === JSON.stringify(N[k]) ? P[k] : L[k]
    }
  }
  return out as unknown as ClientOpsRecord
}
