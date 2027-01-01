import { LoadFailed } from '../components/ui/LoadFailed'
import { useMissedRead } from '../lib/useMissedRead'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { WorkspaceScope } from '../components/workspace/WorkspaceScope'
import { SlidersHorizontal } from 'lucide-react'
import { PageHeader } from '../components/ui/PageHeader'
import { ScheduleTabs } from '../components/journal/ScheduleTabs'
import { ConfirmModal } from '../components/ui/ConfirmModal'
import { useToast } from '../components/ui/toastContext'
import { useKakao } from '../components/ops/useKakao'
import { QuickCapture } from '../components/journal/QuickCapture'
import { JournalList } from '../components/journal/JournalList'
import { JournalReview } from '../components/journal/JournalReview'
import { useViewingPilot } from '../auth/osAccess'
import { reviewPeriod, startWeek, type ReviewWeek } from '../services/journalReview'
import { listClients, editClient } from '../services/clientOpsService'
import {
  JOURNAL_TYPES,
  JOURNAL_TYPE_LABEL,
  applyJournalFilter,
  createJournalEntry,
  deleteJournalEntry,
  listJournal,
  updateJournalEntry,
  type JournalRange,
} from '../services/journalService'
import { nowIso, todayLocalDate } from '../lib/appClock'
import { ENTRY_SAVED } from '../services/journalKind'
import type { ClientOpsRecord } from '../types/clientOps'
import type { JournalEntry, JournalEntryType } from '../types/bridge'
import { ClientPickerOptions } from '../components/ops/ClientPickerOptions'

const RANGE_TITLE: Record<JournalRange, string> = { today: '오늘 기록', week: '주간 돌아보기', all: '전체 기록' }

function isRange(v: string | undefined): v is JournalRange {
  return v === 'today' || v === 'week' || v === 'all'
}

/**
 * 업무 일기 — 왜 그렇게 판단했는지, 누구와 무엇을 이야기했는지, 다음에 무엇을 해야 하는지가
 * 시간축으로 남는 개인 업무기억. 고객에게는 어떤 경로로도 보이지 않는다.
 */
function JournalContent({ workspaceId, userId }: { workspaceId: string | null; userId: string | null }) {
  const { range: rangeParam } = useParams()
  const { showToast } = useToast()
  const range: JournalRange = isRange(rangeParam) ? rangeParam : 'today'
  const today = todayLocalDate()

  const [entries, setEntries] = useState<JournalEntry[]>([])
  const [clients, setClients] = useState<ClientOpsRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [clientFilter, setClientFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState<JournalEntryType | ''>('')
  const [openOnly, setOpenOnly] = useState(false)
  const [find, setFind] = useState('')
  const word = find.trim().toLowerCase()
  /** 거르기 칸은 접어 둔다 — 기록을 보러 온 화면이지 거르러 온 화면이 아니다 */
  const [filterOpen, setFilterOpen] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<JournalEntry | null>(null)
  /** D-1072 주간 돌아보기 — 이번 주 · 지난주. 월요일 아침처럼 이번 주가 비었으면 지난주부터(처음 읽었을 때 한 번만 정한다) */
  const [week, setWeek] = useState<ReviewWeek | null>(null)
  const viewing = useViewingPilot() !== null

  // D-1068 처음 읽기에 실패했으면 '기록된 업무가 없습니다' 대신 [다시 불러오기]
  const { missed, done: readDone, fail: readFail } = useMissedRead(workspaceId)
  /** 이 작업공간을 한 번 읽은 뒤로는 다시 읽는 동안에도 목록을 그대로 둔다 — 한 줄 끝낼 때마다 목록이 사라졌다 처음부터 그려지지 않게 */
  const [readFor, setReadFor] = useState<string | null | undefined>(undefined)
  const load = useCallback(async () => {
    try {
      setLoading(true)
      const [j, c] = await Promise.all([listJournal(workspaceId), listClients(workspaceId)])
      setEntries(j)
      setReadFor(workspaceId)
      setWeek((w) => w ?? startWeek(j, todayLocalDate()))
      setClients(c.filter((r) => r.archivedAt === null))
      readDone()
    } catch (cause) {
      if (!readFail()) showToast(cause instanceof Error ? cause.message : '불러오지 못했습니다.')
    } finally {
      setLoading(false)
    }
  }, [workspaceId, showToast, readDone, readFail])

  useEffect(() => {
    void load()
  }, [load])

  // D-1031 카톡 대화를 붙여 넣으면 약속 · 받을 서류까지 골라 적는 창(오늘 · 업체 화면과 같은 창)
  const kakao = useKakao({
    workspaceId,
    userId,
    clients,
    today,
    onClientSaved: (saved) => setClients((cs) => cs.map((c) => (c.id === saved.id ? saved : c))),
    onJournal: () => void load(),
  })
  const clientNames = useMemo(() => new Map(clients.map((c) => [c.id, c.companyName])), [clients])

  // 지난주를 보면 목록도 그 주 것(지난 일요일까지)
  const listDay = range === 'week' && week === 'last' ? reviewPeriod('last', today).to : today
  const visible = useMemo(
    () =>
      applyJournalFilter(
        entries,
        { range, clientId: clientFilter || null, type: typeFilter || null, openFollowUpsOnly: openOnly },
        listDay,
      ).filter((e) => !word || `${e.content} ${e.clientId ? (clientNames.get(e.clientId) ?? '') : ''}`.toLowerCase().includes(word)),
    [entries, range, clientFilter, typeFilter, openOnly, listDay, word, clientNames],
  )

  const counts = useMemo(() => {
    const byType = new Map<JournalEntryType, number>()
    for (const e of applyJournalFilter(entries, { range }, listDay)) byType.set(e.entryType, (byType.get(e.entryType) ?? 0) + 1)
    return byType
  }, [entries, range, listDay])

  // D-125: 성공 · 실패를 돌려준다 — 예전에는 실패해도 아무것도 돌려주지 않아 적던 글이 성공처럼 지워졌다
  const mutate = async (fn: () => Promise<unknown>, done?: string): Promise<boolean> => {
    try {
      await fn()
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : '저장하지 못했습니다. 적은 글은 그대로 두었습니다.')
      return false
    }
    // 저장은 됐다 — 다시 읽기가 실패해도 성공으로 본다(다시 누르면 두 번 저장된다)
    try {
      await load()
    } catch {
      /* 목록은 다음에 다시 읽는다 */
    }
    if (done) showToast(done)
    return true
  }

  return (
    <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-5">
      {/* D-103: 기록은 '일정' 안의 탭 — 제목도 일정, 아래 탭으로 달력과 오간다 */}
      <PageHeader
        title="일정"
        description={`${RANGE_TITLE[range]} — 관리자 · 다른 사람 · 고객 누구에게도 공유되지 않는 나만의 기록입니다.`}
        // U5(D-542) 일정 탭은 달력 화면과 같은 자리(넓은 PC 는 제목 옆 한 줄)
        nav={<ScheduleTabs />}
      />

      <QuickCapture
        clients={clients}
        onCreate={(input) => mutate(() => createJournalEntry(workspaceId, userId, input), '기록했습니다.')}
        onKakao={kakao.enabled ? kakao.open : undefined}
        // D-506 업체를 골라 적은 메모 → 사정 · 숫자 · 다음 약속 [그 업체에 기록] — 저장 직전에 새로 읽는다(다른 창에서 고친 것을 덮지 않게)
        onTalkRecord={async (id, found) => {
          try {
            const { applyTalk } = await import('../services/homeAsk/talkApply')
            const saved = await editClient(workspaceId, id, (fresh) => applyTalk(fresh, found, nowIso()))
            setClients((cs) => cs.map((c) => (c.id === saved.id ? saved : c)))
            showToast(`${saved.companyName}에 기록했어요 — 회사 정보 · 상황 예시 · 다음 할 일`)
            return true
          } catch (cause) {
            showToast(cause instanceof Error ? cause.message : '저장하지 못했습니다.')
            return false
          }
        }}
      />

      {/* D-1072 이 주에 한 일 · 이야기했는데 다음이 비어 있는 곳(대표가 팀장 화면을 볼 때는 일기가 보이지 않으니 그리지 않는다) */}
      {range === 'week' && !missed && week && !viewing && (
        <JournalReview
          entries={entries}
          clients={clients}
          today={today}
          week={week}
          onWeek={setWeek}
          workspaceId={workspaceId}
          onSaved={(saved) => setClients((cs) => cs.map((c) => (c.id === saved.id ? saved : c)))}
        />
      )}

      {/* 거르기 · 건수 (기간은 위 일정 탭) */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-expanded={filterOpen}
          onClick={() => setFilterOpen((v) => !v)}
          className={`tap t-sub rounded-(--radius-control) border px-3 py-2 font-medium ${
            clientFilter || typeFilter || openOnly || word
              ? 'border-brand-300 bg-brand-50 text-brand-700'
              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`}
        >
          <SlidersHorizontal aria-hidden="true" className="mr-1 inline size-4" />
          거르기
        </button>
        {!missed && !(loading && visible.length === 0) && <span className="t-sub ml-auto text-slate-500">{visible.length}건</span>}
      </div>

      {filterOpen && (
        <div className="flex flex-wrap items-center gap-2 rounded-(--radius-panel) border border-slate-200 bg-white p-3">
          <input
            type="search"
            value={find}
            onChange={(e) => setFind(e.target.value)}
            placeholder="기록에서 찾기"
            aria-label="기록에서 찾기"
            data-testid="journal-find"
            className="t-sub h-11 w-full rounded-(--radius-control) border border-slate-300 px-3 text-slate-900 sm:h-10 sm:w-56"
          />
          <select
            value={clientFilter}
            onChange={(e) => setClientFilter(e.target.value)}
            aria-label="업체로 보기"
            className="t-sub h-11 rounded-(--radius-control) border border-slate-300 px-2.5 text-slate-700 sm:h-10"
          >
            <option value="">모든 업체</option>
            <ClientPickerOptions clients={clients} />
          </select>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as JournalEntryType | '')}
            aria-label="종류로 보기"
            className="t-sub h-11 rounded-(--radius-control) border border-slate-300 px-2.5 text-slate-700 sm:h-10"
          >
            <option value="">모든 종류</option>
            {JOURNAL_TYPES.map((t) => (
              <option key={t} value={t}>
                {JOURNAL_TYPE_LABEL[t]}{counts.get(t) ? ` (${counts.get(t)})` : ''}
              </option>
            ))}
          </select>
          <label className="t-sub tap inline-flex cursor-pointer items-center gap-1.5 text-slate-600">
            <input type="checkbox" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} className="size-5 accent-brand-600" />
            안 끝난 할 일만
          </label>
        </div>
      )}

      {missed ? (
        <LoadFailed busy={loading} onRetry={() => void load()} />
      ) : loading && readFor !== workspaceId ? (
        <p className="py-8 text-center text-[0.9375rem] text-slate-500">불러오는 중…</p>
      ) : (
        <JournalList
          key={`${range}|${clientFilter}|${typeFilter}|${openOnly}|${word}`}
          entries={visible}
          clientNames={clientNames}
          today={today}
          showDate={range !== 'today'}
          onToggleComplete={(e) => mutate(() => updateJournalEntry(e, { completed: !e.completed }))}
          onTogglePin={(e) => mutate(() => updateJournalEntry(e, { pinned: !e.pinned }))}
          onEdit={(e, content) => mutate(() => updateJournalEntry(e, { content }), '수정했습니다.')}
          onDelete={(e) => setPendingDelete(e)}
          emptyTitle={word ? '찾는 낱말이 든 기록이 없습니다.' : range === 'today' ? '오늘 기록된 업무가 없습니다.' : '이 기간에 기록이 없습니다.'}
        />
      )}

      {kakao.sheet}
      <ConfirmModal
        open={pendingDelete !== null}
        title="기록 삭제"
        message={pendingDelete?.clientId && ENTRY_SAVED.test(pendingDelete.content) ? '이 글만 지워요(되돌릴 수 없어요). 약속 결과를 적을 때 같이 저장한 회사 정보 · 다음 약속 · 부탁한 서류는 업체 화면에 그대로 있어요.' : '이 기록을 지웁니다. 되돌릴 수 없습니다.'}
        confirmLabel="지우기"
        danger
        onConfirm={() => {
          const target = pendingDelete
          setPendingDelete(null)
          if (target) void mutate(() => deleteJournalEntry(target), '지웠습니다.')
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  )
}

export function JournalPage() {
  return <WorkspaceScope>{(ctx) => <JournalContent workspaceId={ctx.workspaceId} userId={ctx.userId} />}</WorkspaceScope>
}
