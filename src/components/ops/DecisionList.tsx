/**
 * 확인함 줄 (D-158) — 프로그램이 준비한 것에 '맞아요 / 아니에요' 만 고른다.
 * 맞아요: 정보 넣기 · 할 일 걸기 · 도전 체크 · 요청 문구 복사(결정마다 다름). 아니에요: 다시 묻지 않는다.
 */
import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Check, CheckCheck, ChevronDown, ExternalLink, X } from 'lucide-react'
import type { ClientOpsRecord } from '../../types/clientOps'
import type { JournalEntry, PortalClientLink } from '../../types/bridge'
import { DECISION_KIND_LABEL, weekdayOnOrAfter, type DecisionKind } from '../../services/decisionLabels'
import type { Decision, DecisionTouch } from '../../services/decisions'
// D-481 답하기 · 되돌리기(판정 엔진 파일)는 누를 때 — 목록이 보일 때는 이미 받아 둔 상태라 바로 쓴다
const decisionsEngine = () => import('../../services/decisions')
import { normalizeClientOps, saveClient } from '../../services/clientOpsService'
import type { GrantNotice } from '../../services/grants/grantMatch'
import type { GrantBrief } from '../../services/grants/grantBrief'
import { createJournalEntry, deleteJournalEntry, setTodosDone } from '../../services/journalService'
import { listDocuments, requestDocument } from '../../services/customerBridgeService'
import { addDaysLocal } from '../../services/clientOpsNextAction'
import { nowIso } from '../../lib/appClock'
import { copyText } from '../../lib/copyText'
import { useToast } from '../ui/toastContext'
import { Button } from '../ui/Button'
import { Fold, useFold } from '../ui/fold'
import { NO_DECISIONS, useAllDecisions } from './useAllDecisions'
import { useGrowingCount } from '../../lib/useGrowingCount'

const KIND_CLASS: Record<DecisionKind, string> = {
  fact: 'border-cat-client-200 bg-cat-client-50 text-cat-client-700',
  module: 'border-cat-plan-200 bg-cat-plan-50 text-cat-plan-700',
  grant: 'border-cat-fund-200 bg-cat-fund-50 text-cat-fund-700',
  doc: 'border-cat-doc-200 bg-cat-doc-50 text-cat-doc-700',
  money: 'border-cat-money-200 bg-cat-money-50 text-cat-money-700',
  stale: 'border-warning-200 bg-warning-50 text-warning-800',
  next: 'border-brand-200 bg-brand-50 text-brand-700',
  followup: 'border-slate-300 bg-slate-50 text-slate-700',
  shelf: 'border-cat-doc-200 bg-cat-doc-50 text-cat-doc-700',
  autofill: 'border-cat-client-200 bg-cat-client-50 text-cat-client-700',
  apply: 'border-cat-fund-200 bg-cat-fund-50 text-cat-fund-700',
  hire: 'border-cat-plan-200 bg-cat-plan-50 text-cat-plan-700',
  handed: 'border-slate-300 bg-slate-50 text-slate-700',
}

/**
 * 답하기 — 저장 직전의 최신 업체 기록 위에 적고, 할 일 · 복사는 여기서 한다.
 * save 는 기록을 저장하고 저장된 기록을 돌려준다(업체 상세는 commit, 다른 화면은 saveClient).
 */
export function useDecisionAnswer({
  workspaceId,
  userId,
  today,
  notices,
  latest,
  save,
  linkOf,
  onTodosRemoved,
}: {
  workspaceId: string | null
  userId: string | null
  today: string
  notices: readonly GrantNotice[]
  latest: (clientId: string) => ClientOpsRecord | undefined
  save: (next: ClientOpsRecord) => Promise<ClientOpsRecord | null>
  /** D-161: 고객 플랫폼 연결 — 있으면 서류 요청을 고객 화면에도 올린다 */
  linkOf?: (clientId: string) => PortalClientLink | null
  /** D-161: 되돌리기로 지운 할 일(화면 목록에서 빼게) */
  onTodosRemoved?: (ids: string[]) => void
}) {
  const { showToast } = useToast()
  const [busy, setBusy] = useState<string | null>(null)
  // 되돌리기는 알림이 뜬 뒤에 누른다 — 그때의 최신 기록을 읽어야 한다
  const latestRef = useRef(latest)
  latestRef.current = latest
  const saveRef = useRef(save)
  saveRef.current = save

  /** 접수한(또는 접수를 되돌린) 공고의 '신청 준비' 할 일 맞추기 — 못 해도 답 저장에는 영향이 없다 */
  const settlePrep = (before: ClientOpsRecord, after: ClientOpsRecord) => {
    void import('../../services/pitchFollow').then((m) => m.settleApplyPrep(workspaceId, before, after)).catch(() => undefined)
  }

  /** D-161: 그 답이 바꾼 것만 되돌린다(기록 · 할 일). 복사한 문구 · 고객 화면에 올린 요청은 되돌리지 않는다 */
  const undo = async (steps: { d: Decision; prev: ClientOpsRecord; next: ClientOpsRecord }[], todos: JournalEntry[], closed?: Promise<string[]>) => {
    try {
      const fresh = new Map<string, ClientOpsRecord>()
      for (const st of [...steps].reverse()) {
        const cur = fresh.get(st.d.clientId) ?? latestRef.current(st.d.clientId)
        if (!cur) continue
        const { undoDecision } = await decisionsEngine()
        const saved = await saveRef.current(undoDecision(cur, st.prev, st.next, st.d.id))
        // D-1066 '접수했어요' 를 되돌리면 그때 같이 끝낸 '신청 준비' 할 일도 다시 연다
        if (saved && st.d.effect.type === 'apply') settlePrep(cur, saved)
        // D-1025 업체 기록을 못 되돌렸으면 할 일도 지우지 않는다(할 일만 사라지고 '되돌렸습니다' 라고 했다)
        if (!saved) throw new Error('저장하지 못했어요. 잠시 뒤 다시 해 주세요')
        fresh.set(saved.id, saved)
      }
      for (const t of todos) await deleteJournalEntry(t)
      if (todos.length) onTodosRemoved?.(todos.map((t) => t.id))
      if (closed) await setTodosDone(workspaceId, await closed, false)
      showToast(steps.length > 1 ? `${steps.length}건을 되돌렸습니다` : '되돌렸습니다')
    } catch (cause) {
      showToast(cause instanceof Error ? `되돌리지 못했습니다 — ${cause.message}` : '되돌리지 못했습니다')
    }
  }

  /** 고객 화면 '요청받은 서류' 에 올리기 — 이미 요청 중인 서류는 또 올리지 않는다. 올린 개수 */
  const postDocs = async (d: Decision): Promise<number> => {
    if (d.effect.type !== 'copy' || !d.effect.docs?.length) return 0
    const link = linkOf?.(d.clientId)
    if (!link) return 0
    // D-1022 못 읽었으면 '요청한 적 없음' 이 아니다 — 같은 서류를 두 번 요청하지 않게 멈춘다(부르는 쪽이 못 올렸다고 알린다)
    const have = await listDocuments(workspaceId, link.id)
    let n = 0
    for (const doc of d.effect.docs) {
      if (have.some((x) => x.documentType === doc.key && x.status === 'requested')) continue
      await requestDocument(workspaceId, { linkId: link.id, operationsClientId: d.clientId, documentType: doc.key, title: doc.label, customerNote: '유효기간이 지났거나 곧 끝나 새로 받아야 합니다.' })
      n += 1
    }
    return n
  }

  const makeTodo = (d: Decision) =>
    d.effect.type === 'todo'
      ? createJournalEntry(workspaceId, userId, {
          entryDate: today,
          entryType: 'follow_up',
          content: d.effect.text,
          clientId: d.clientId,
          // D-161: 할 일 기한도 주말을 피한다
          dueDate: weekdayOnOrAfter(addDaysLocal(today, d.effect.dueInDays)),
        })
      : Promise.resolve(null)

  const answer = async (d: Decision, a: 'yes' | 'no'): Promise<JournalEntry | null> => {
    if (!latest(d.clientId) || busy) return null
    setBusy(d.id)
    let made: JournalEntry | null = null
    try {
      // 복사는 먼저(클립보드는 누른 바로 그때만 허락된다)
      if (a === 'yes' && d.effect.type === 'copy') {
        const ok = await copyText(d.effect.text)
        if (!ok) {
          showToast(d.kind === 'doc' ? '복사하지 못했습니다 — 서류 탭의 서류 요청 문구에서 복사해 주세요' : '복사하지 못했습니다 — 다시 눌러 주세요')
          return null
        }
      }
      // D-161: 기록은 복사가 끝난 뒤의 최신 것으로(그 사이 올라간 서류를 덮지 않게)
      const rec = latest(d.clientId)
      if (!rec) return null
      // D-161: 할 일을 먼저 만든다 — 기록부터 저장하면 할 일 만들기가 실패했을 때 질문만 사라졌다
      if (a === 'yes') made = await makeTodo(d)
      // 복사는 위에서 이미 끝났다(클립보드는 누른 바로 그때만) — 엔진은 그 뒤에
      const { withDecisionAnswer } = await decisionsEngine()
      const next = withDecisionAnswer(rec, d, a, notices, nowIso())
      // D-1032 그 사이 다른 곳에서 정리한 신청 건 — 저장할 것도 답으로 남길 것도 없다
      if (d.effect.type === 'apply' && next === rec) {
        showToast('그 사이 바뀐 신청 건이에요 — 신청 건에서 지금 상태를 봐 주세요')
        return null
      }
      if (d.effect.type === 'hire' && next === rec) {
        showToast('그 사이 바뀐 계획이에요 — 업체 화면의 채용 계획에서 지금 상태를 봐 주세요')
        return null
      }
      if (d.effect.type === 'left-drop' && next === rec) {
        showToast('그 사이 바뀐 업체예요 — 수금 탭에서 지금 상태를 봐 주세요')
        return null
      }
      let saved: ClientOpsRecord | null = null
      try {
        saved = await save(next)
      } catch (cause) {
        if (made) await deleteJournalEntry(made).catch(() => undefined)
        throw cause
      }
      if (!saved) {
        if (made) await deleteJournalEntry(made).catch(() => undefined)
        return null
      }
      // D-1065 '접수했어요' 라고 답한 공고의 '신청 준비' 할 일도 끝낸다(저장된 뒤에만 · 할 일을 못 읽어도 답은 저장됐다)
      if (d.effect.type === 'apply') settlePrep(rec, saved)
      let posted = 0
      if (a === 'yes') {
        try {
          posted = await postDocs(d)
        } catch {
          showToast('고객 화면에 올리지 못했습니다 — 문구는 복사했습니다. 카톡으로 보내 주세요')
          return made
        }
      }
      const text =
        a === 'no'
          ? (d.noText ?? '다시 묻지 않습니다')
          : posted > 0
            ? `요청 문구를 복사하고 고객 화면에도 서류 ${posted}건을 요청했습니다`
            : a === 'yes' && d.effect.type === 'fee-claim' && next.fees === rec.fees
              ? '그 사이 바뀌어 그대로 두었어요 — 수금 탭에서 보세요'
            : d.doneText
              ? d.doneText
              : d.effect.type === 'clear-corp-number'
                ? '법인등록번호 칸을 비웠습니다'
                : d.effect.type === 'fact'
                ? '업체 정보에 넣었습니다'
                : d.effect.type === 'todo'
                  ? `할 일로 걸었습니다 — ${weekdayOnOrAfter(addDaysLocal(today, d.effect.dueInDays)).slice(5).replace('-', '/')}`
                  : d.effect.type === 'grant'
                    ? '도전 체크 — 마감을 일정 · 오늘에 띄웁니다'
                    : '서류 요청 문구를 복사했습니다 — 카톡에 붙여 보내세요'
      // 고객 화면에 올린 요청은 되돌리기로 거둘 수 없어 단추를 두지 않는다
      const todos = made ? [made] : []
      // D-1040 끝낸 서류 요청의 '받았는지 확인' 할 일도 같이 끝낸다
      const closed = a === 'yes' && d.effect.type === 'left-drop' && d.effect.todoIds.length ? setTodosDone(workspaceId, d.effect.todoIds, true) : undefined
      showToast(text, posted > 0 ? undefined : { label: '되돌리기', onClick: () => void undo([{ d, prev: rec, next: normalizeClientOps(next) }], todos, closed) })
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : '저장하지 못했습니다. 다시 눌러 주세요.')
    } finally {
      setBusy(null)
    }
    return made
  }

  /**
   * D-160: 같은 종류 여러 건을 한 번에 [맞아요] — 복사(카톡 문구)는 하나씩 보내야 하므로 부르는 쪽에서 뺀다.
   * 같은 업체 결정이 여럿이면 앞에서 저장한 기록 위에 이어서 적는다(덮지 않게).
   */
  const answerMany = async (ds: Decision[]): Promise<JournalEntry[]> => {
    if (busy || ds.length === 0) return []
    setBusy('many')
    const fresh = new Map<string, ClientOpsRecord>()
    const made: JournalEntry[] = []
    const steps: { d: Decision; prev: ClientOpsRecord; next: ClientOpsRecord }[] = []
    let ok = 0
    try {
      for (const d of ds) {
        // 지우는 결정(주민등록번호일 수 있는 법인번호)은 한 번에 처리하지 않는다 — 하나씩 보고 누른다
        // D-303: 고르는 주주 관계는 하나씩(고르지 않은 [맞아요] 로 묻지 않게 되지 않도록)
        if (d.effect.type === 'copy' || d.effect.type === 'clear-corp-number' || d.effect.type === 'holder-relation' || d.effect.type === 'apply' || d.effect.type === 'hire' || d.effect.type === 'left-drop') continue
        const rec = fresh.get(d.clientId) ?? latest(d.clientId)
        if (!rec) continue
        // 할 일 먼저 — 기록 저장이 실패하면 지운다
        const todo = await makeTodo(d)
        const { withDecisionAnswer } = await decisionsEngine()
        const next = withDecisionAnswer(rec, d, 'yes', notices, nowIso())
        let saved: ClientOpsRecord | null = null
        try {
          saved = await save(next)
        } catch (cause) {
          if (todo) await deleteJournalEntry(todo).catch(() => undefined)
          throw cause
        }
        if (!saved) {
          if (todo) await deleteJournalEntry(todo).catch(() => undefined)
          break
        }
        if (todo) made.push(todo)
        fresh.set(saved.id, saved)
        steps.push({ d, prev: rec, next: normalizeClientOps(next) })
        ok += 1
      }
      showToast(ok === ds.length ? `${ok}건 모두 처리했습니다` : `${ok}건 처리했습니다 — 나머지는 다시 눌러 주세요`, ok > 0 ? { label: '되돌리기', onClick: () => void undo(steps, [...made]) } : undefined)
    } catch (cause) {
      showToast(cause instanceof Error ? `${ok}건 처리 · ${cause.message}` : `${ok}건 처리했습니다 — 나머지는 저장하지 못했습니다`, ok > 0 ? { label: '되돌리기', onClick: () => void undo(steps, [...made]) } : undefined)
    } finally {
      setBusy(null)
    }
    return made
  }
  return { answer, answerMany, busy }
}

/**
 * D-182: 맞는 공고 한 장 핵심 — '자세히' 를 누르면 그 자리에서 펼친다(다른 화면으로 가지 않는다).
 * 금액을 맨 앞 · 크게. 다른 공고까지 보려면 아래 '이 업체 공고 더 보기'.
 */
function GrantBriefPanel({ b, morePath }: { b: GrantBrief; morePath: string | null }) {
  const row = (label: string, value: string, strong = false) =>
    value ? (
      <div className="flex min-w-0 flex-col gap-0.5">
        <dt className="t-meta font-semibold text-slate-500">{label}</dt>
        <dd className={`break-keep [overflow-wrap:anywhere] ${strong ? 'text-[1rem] font-bold text-slate-900' : 't-sub text-slate-800'}`}>{value}</dd>
      </div>
    ) : null
  return (
    <div data-testid="decision-grant-brief" className="flex flex-col gap-3 rounded-(--radius-control) border border-cat-fund-200 bg-cat-fund-50/50 p-3 sm:p-4">
      <dl className="grid grid-cols-1 gap-x-4 gap-y-2.5 sm:grid-cols-2">
        <div data-testid="grant-brief-amount">{row('지원 금액', b.amount || '공고에 금액이 안 적혀 있어요', !!b.amount)}</div>
        {row('접수 기간', [b.period, b.deadline].filter(Boolean).join(' · '))}
        {row('선정 규모', b.slots)}
        {row('분야 · 기관', [b.category, b.agency].filter(Boolean).join(' · '))}
      </dl>
      {b.target && (
        <div className="flex flex-col gap-0.5">
          <p className="t-meta font-semibold text-slate-500">지원 대상</p>
          <p className="t-sub break-keep [overflow-wrap:anywhere] text-slate-800">{b.target}</p>
        </div>
      )}
      {(b.fits.length > 0 || b.conditions.length > 0) && (
        <div className="flex flex-col gap-1">
          <p className="t-meta font-semibold text-slate-500">{b.fits.length > 0 ? '이 업체와 맞는 조건' : '공고 조건'}</p>
          <ul className="flex flex-col gap-0.5" data-testid="grant-brief-fits">
            {(b.fits.length > 0 ? b.fits : b.conditions).map((t) => (
              <li key={t} className="t-sub flex items-start gap-1.5 break-keep [overflow-wrap:anywhere] text-slate-800">
                <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success-600" />
                <span className="min-w-0">{t}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {b.checks.length > 0 && (
        <p className="t-sub break-keep [overflow-wrap:anywhere] text-warning-800">더 확인할 것 — {b.checks.join(' · ')}</p>
      )}
      {b.summary && <p className="t-sub break-keep [overflow-wrap:anywhere] text-slate-600">{b.summary}</p>}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {b.url && (
          <a href={b.url} target="_blank" rel="noreferrer noopener" data-testid="grant-brief-source" className="tap t-sub inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline">
            공고 원문 <ExternalLink aria-hidden="true" className="size-4" />
          </a>
        )}
        {morePath && (
          <Link to={morePath} data-testid="grant-brief-more" className="tap t-sub inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-brand-700 hover:underline">
            이 업체 공고 더 보기 <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        )}
      </div>
    </div>
  )
}

/** D-183: 펼친 줄(바로 넣은 값 하나하나 · 겹친 서류 하나하나) */
function RowsPanel({ rows }: { rows: NonNullable<Decision['rows']> }) {
  return (
    <ul data-testid="decision-rows" className="flex flex-col divide-y divide-slate-100 rounded-(--radius-control) border border-slate-200 bg-slate-50/60">
      {rows.map((r, i) => (
        <li key={`${r.label}-${i}`} className="flex flex-col gap-0.5 px-3 py-2 sm:flex-row sm:items-baseline sm:gap-3">
          <span className="t-meta w-32 shrink-0 font-semibold text-slate-500">{r.label}</span>
          <span className="t-sub min-w-0 flex-1 font-semibold break-keep [overflow-wrap:anywhere] text-slate-900">{r.value}</span>
          {r.note && <span className="t-meta min-w-0 break-keep [overflow-wrap:anywhere] text-slate-500">{r.note}</span>}
        </li>
      ))}
    </ul>
  )
}

export function DecisionList({
  decisions,
  busy,
  onAnswer,
  showClient = true,
  limit,
  linked,
  resetKey,
  compact = false,
}: {
  decisions: Decision[]
  busy: string | null
  onAnswer: (d: Decision, a: 'yes' | 'no') => void
  showClient?: boolean
  limit?: number
  /** D-161: 고객 플랫폼이 연결된 업체 — 서류 요청은 고객 화면에도 올라간다고 단추에 밝힌다 */
  linked?: (clientId: string) => boolean
  /** D-479 바뀌면(종류 칩) 처음 40건부터 다시 */
  resetKey?: unknown
  /**
   * D-627 글자 수 한도 — 처음엔 3건 · 한 줄씩(종류 · 업체 · 무엇). 줄을 누르면 그 건의 까닭 · 답 단추가 펼쳐진다.
   * [n건 더 보기] 로 나머지. [모두 펼치기] 를 해 둔 사람은 예전처럼 다 펼친 채(decide.rows · decide.more).
   */
  compact?: boolean
}) {
  // D-479 limit 이 없으면 40건씩 — 업체 1,000곳이면 5,000건을 한 번에 그리느라 화면이 멈췄다(순서 · 모양은 그대로)
  const [growCount, moreRef] = useGrowingCount(limit ? 0 : decisions.length, resetKey, 40)
  const base = limit ? decisions.slice(0, limit) : decisions.slice(0, growCount)
  const [rowsAll] = useFold('decide.rows', false)
  const [moreAll, setMoreAll] = useFold('decide.more', false)
  const [openRows, setOpenRows] = useState<ReadonlySet<string>>(() => new Set())
  const shown = compact && !moreAll ? base.slice(0, 3) : base
  const hiddenCount = compact && !moreAll ? decisions.length - shown.length : 0
  // D-182: 펼친 공고 하나(다시 누르면 접힌다)
  const [openId, setOpenId] = useState<string | null>(null)
  // D-183: 고르는 결정 — 고른 칸(결정마다)
  const [picked, setPicked] = useState<Record<string, string>>({})
  const navigate = useNavigate()
  return (
    <ul className="flex flex-col divide-y divide-slate-100 rounded-(--radius-panel) border border-slate-200 bg-white" data-testid="decision-list">
      {shown.map((d, idx) => {
        const rowKey = `${d.clientId}:${d.id}`
        const rowOpen = !compact || rowsAll || openRows.has(rowKey)
        return (
        <li key={rowKey} className="flex flex-col gap-2 px-4 py-3" data-testid="decision" data-kind={d.kind} data-client={d.clientId} data-open={rowOpen ? '1' : '0'}>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className={`t-meta rounded-full border px-2 py-0.5 font-semibold ${KIND_CLASS[d.kind]}`}>{DECISION_KIND_LABEL[d.kind]}</span>
            {showClient && (
              <Link to={`/ops/clients/${d.clientId}?tab=smart`} className="tap t-sub inline-flex items-center font-semibold [overflow-wrap:anywhere] text-slate-700 hover:text-brand-700 hover:underline">
                {d.clientName}
              </Link>
            )}
          </div>
          {compact ? (
            <button
              type="button"
              aria-expanded={rowOpen}
              onClick={() => setOpenRows((cur) => { const n = new Set(cur); if (n.has(rowKey)) n.delete(rowKey); else n.add(rowKey); return n })}
              className="tap -mx-1 flex items-start gap-2 rounded-(--radius-control) px-1 text-left hover:bg-slate-50"
              data-testid="decision-toggle"
            >
              <span className="t-body min-w-0 flex-1 font-semibold break-keep [overflow-wrap:anywhere] text-slate-900" data-testid="decision-title">{d.title}</span>
              <ChevronDown aria-hidden="true" className={`mt-1 size-4 shrink-0 text-slate-400 transition-transform ${rowOpen ? 'rotate-180' : ''}`} />
            </button>
          ) : (
            <p className="t-body font-semibold break-keep [overflow-wrap:anywhere] text-slate-900" data-testid="decision-title">{d.title}</p>
          )}
          {rowOpen && (
          <>
          <p className="t-sub break-keep [overflow-wrap:anywhere] text-slate-600">{d.why}</p>
          {d.choices && (
            <label className="t-sub flex min-w-0 flex-col gap-1 text-slate-600 sm:flex-row sm:items-center sm:gap-2">
              <span className="shrink-0 font-semibold text-slate-700">{d.choiceLabel ?? '이 파일은'}</span>
              <select
                value={picked[`${d.clientId}:${d.id}`] ?? ''}
                onChange={(e) => setPicked((p) => ({ ...p, [`${d.clientId}:${d.id}`]: e.target.value }))}
                data-testid="decision-choice"
                aria-label={d.choicePrompt ?? '무슨 서류인지 고르기'}
                className="tap t-sub min-w-0 rounded-(--radius-control) border border-slate-300 bg-white px-2 py-2 text-slate-800 focus:border-brand-500 focus:outline-none sm:max-w-xs"
              >
                <option value="">{d.choicePrompt ?? '서류 종류 고르기'}</option>
                {d.choices.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {/* UIX-2(D-548) 칠한 단추는 맨 위(가장 급한) 한 건만 — 예전엔 카드마다 칠해져 화면에 검은 단추가 줄줄이 섰다. 나머지는 테두리 단추(같은 일) */}
            <Button
              size="sm"
              variant={idx === 0 ? 'primary' : 'secondary'}
              className={idx === 0 ? '' : 'font-semibold text-slate-900'}
              disabled={busy !== null || (!!d.choices && !picked[`${d.clientId}:${d.id}`])}
              onClick={() => {
                // D-1032 금액을 몰라 한 번에 못 적는 답은 적을 곳으로
                if (d.yesPath) return void navigate(d.yesPath)
                const choice = picked[`${d.clientId}:${d.id}`]
                // D-183: 고르는 결정은 고른 칸으로 — 결정마다 effect 의 to 를 채워 넘긴다
                onAnswer(
                  d.choices && choice && d.effect.type === 'shelf-move'
                    ? { ...d, effect: { ...d.effect, to: choice } }
                    : d.choices && choice && d.effect.type === 'holder-relation'
                      ? { ...d, effect: { ...d.effect, relation: choice } }
                      : d.choices && choice && d.effect.type === 'apply'
                        ? { ...d, effect: { ...d.effect, result: choice === 'selected' ? 'selected' : 'rejected' } }
                        : d,
                  'yes',
                )
              }}
              data-testid="decision-yes"
            >
              <Check aria-hidden="true" className="size-4" /> {d.kind === 'doc' && linked?.(d.clientId) ? '요청 보내기(문구 · 고객 화면)' : d.yesLabel}
            </Button>
            <Button size="sm" variant={idx === 0 ? 'secondary' : 'ghost'} disabled={busy !== null} onClick={() => onAnswer(d, 'no')} data-testid="decision-no">
              <X aria-hidden="true" className="size-4" /> {d.noLabel}
            </Button>
            {d.grant || d.rows ? (
              <button
                type="button"
                aria-expanded={openId === `${d.clientId}:${d.id}`}
                data-testid="decision-more"
                onClick={() => setOpenId((cur) => (cur === `${d.clientId}:${d.id}` ? null : `${d.clientId}:${d.id}`))}
                className="tap t-sub ml-auto inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline"
              >
                {openId === `${d.clientId}:${d.id}` ? '접기' : '자세히'}
                <ChevronDown aria-hidden="true" className={`size-4 transition-transform ${openId === `${d.clientId}:${d.id}` ? 'rotate-180' : ''}`} />
              </button>
            ) : (
              d.openPath && (
                <Link to={d.openPath} className="tap t-sub ml-auto inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline">
                  {d.openLabel ?? '자세히'} <ArrowRight aria-hidden="true" className="size-4" />
                </Link>
              )
            )}
          </div>
          {d.grant && openId === `${d.clientId}:${d.id}` && <GrantBriefPanel b={d.grant} morePath={d.openPath} />}
          {!d.grant && d.rows && openId === `${d.clientId}:${d.id}` && <RowsPanel rows={d.rows} />}
          </>
          )}
        </li>
        )
      })}
      {hiddenCount > 0 && (
        <li className="px-4 py-2">
          <button type="button" onClick={() => setMoreAll(true)} data-testid="decision-show-all" className="tap t-sub rounded-(--radius-control) px-2 py-2 font-semibold text-brand-700 hover:bg-brand-50">
            {hiddenCount}건 더 보기
          </button>
        </li>
      )}
      {!limit && growCount < decisions.length && (!compact || moreAll) && (
        <li ref={moreRef} className="t-meta px-4 py-3 text-center text-slate-500" data-testid="decision-more-list" aria-live="polite">
          아래로 내리면 {decisions.length - growCount}건 더 보여요
        </li>
      )}
    </ul>
  )
}

/**
 * 오늘 화면 — 확인할 것 위의 셋(바로 답하기) + 모두 보기. 없으면 칸을 그리지 않는다.
 */
export function TodayDecisions({
  clients,
  today,
  workspaceId,
  userId,
  notices,
  usable,
  onSaved,
  onTodo,
  linkOf,
  onTodosRemoved,
  touch = null,
}: {
  /** D-1026 업무 일기의 마지막 연락 — 없으면 '다시 연락' 은 묻지 않는다 */
  touch?: DecisionTouch
  linkOf?: (clientId: string) => PortalClientLink | null
  onTodosRemoved?: (ids: string[]) => void
  clients: ClientOpsRecord[]
  today: string
  workspaceId: string | null
  userId: string | null
  notices: readonly GrantNotice[]
  usable: (key: string) => boolean
  onSaved: (r: ClientOpsRecord) => void
  onTodo: (e: JournalEntry) => void
}) {
  // D-479 업체가 많으면 나눠 계산 — 다 모이기 전에는 칸을 그리지 않는다
  const all = useAllDecisions(clients, today, notices, usable, touch) ?? NO_DECISIONS
  const { answer, busy } = useDecisionAnswer({
    workspaceId,
    userId,
    today,
    notices,
    latest: (id) => clients.find((c) => c.id === id),
    save: async (next) => {
      const saved = await saveClient(next)
      onSaved(saved)
      return saved
    },
    linkOf,
    onTodosRemoved,
  })
  if (all.length === 0) return null
  return (
    // D-192: 접는 목차 — 설명 글은 목차에 마우스를 올리거나 ⓘ 를 누르면
    <Fold
      id="today.decide"
      title="확인할 것"
      headingId="today-decide-title"
      testId="today-decide"
      // D-357 화면 원칙 — 첫 화면은 단순하게: 접힌 채로 숫자만(누르면 하나씩 맞다 · 아니다)
      summary="누르면 하나씩 — 맞다 · 아니다만 고르면 끝"
      icon={
        <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
          <CheckCheck className="size-4" />
        </span>
      }
      count={all.length}
      countTone="brand"
      action={
        <Link to="/ops/decide" className="tap inline-flex items-center text-[0.875rem] font-medium text-brand-700 hover:underline" data-testid="today-decide-all">
          모두 보기
        </Link>
      }
    >
      <DecisionList
        decisions={all}
        busy={busy}
        limit={3}
        linked={(id) => !!linkOf?.(id)}
        onAnswer={(d, a) =>
          void answer(d, a).then((made) => {
            if (made) onTodo(made)
          })
        }
      />
    </Fold>
  )
}
