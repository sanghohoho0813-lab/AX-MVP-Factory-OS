import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ClientOpsRecord } from '../../types/clientOps'
import type { JournalEntry } from '../../types/bridge'
import { useToast } from '../ui/toastContext'
import { ConfirmModal } from '../ui/ConfirmModal'
import { QuickCapture } from '../journal/QuickCapture'
import { JournalList } from '../journal/JournalList'
import {
  applyJournalFilter,
  createJournalEntry,
  deleteJournalEntry,
  listJournal,
  updateJournalEntry,
} from '../../services/journalService'
import { nowIso, todayLocalDate } from '../../lib/appClock'
import { ENTRY_SAVED } from '../../services/journalKind'
import { applyTalk } from '../../services/homeAsk/talkApply'
import { LoadFailed } from '../ui/LoadFailed'
import { useMissedRead } from '../../lib/useMissedRead'
import { useSearchParams } from 'react-router-dom'
import { X } from 'lucide-react'

/**
 * 업체 상세 > 업무 일기 탭 — 이 고객과 관련된 기록만. 고객에게는 보이지 않는다.
 * D-505 적은 메모에서 사정 · 숫자 · 다음 약속을 읽어(오늘 대화창과 같은 규칙) [이 업체에 기록] 한 번 — onCommit 이 있을 때만.
 */
export function ClientJournalTab({
  record,
  workspaceId,
  userId,
  onCommit,
  latest,
  onKakao,
}: {
  record: ClientOpsRecord
  workspaceId: string | null
  userId: string | null
  /** 업체 기록 저장(성공하면 true) */
  onCommit?: (next: ClientOpsRecord) => Promise<boolean>
  /** 저장 중에도 가장 새 기록 */
  latest?: () => ClientOpsRecord | null
  /** D-1031 카톡 대화 붙여넣기 창(없으면 단추도 없다) */
  onKakao?: (text?: string) => boolean
}) {
  const { showToast } = useToast()
  const today = todayLocalDate()
  const [entries, setEntries] = useState<JournalEntry[]>([])
  const [loading, setLoading] = useState(true)
  /** D-1069 못 읽었으면 '기록이 없습니다' 대신 [다시 불러오기] */
  const { missed, done: readDone, fail: readFail } = useMissedRead(workspaceId)
  const [pendingDelete, setPendingDelete] = useState<JournalEntry | null>(null)
  /** 말로 찾은 낱말('골프 얘기 나온 기록') — 그 낱말이 든 기록만 보인다(긴 목록에서 다시 찾지 않게) */
  const [params, setParams] = useSearchParams()
  const find = (params.get('find') ?? '').trim()

  /** 한 번 읽은 뒤로는 다시 읽는 동안에도 목록을 그대로 둔다(끝낼 때마다 처음부터 그려지지 않게) */
  const [readFor, setReadFor] = useState<string | null | undefined>(undefined)
  const load = useCallback(async () => {
    try {
      setLoading(true)
      setEntries(await listJournal(workspaceId))
      setReadFor(workspaceId)
      readDone()
    } catch (cause) {
      if (readFail()) return
      showToast(cause instanceof Error ? cause.message : '불러오지 못했습니다.')
    } finally {
      setLoading(false)
    }
  }, [workspaceId, showToast, readDone, readFail])

  useEffect(() => {
    void load()
  }, [load])

  const mine = useMemo(() => applyJournalFilter(entries, { range: 'all', clientId: record.id }, today), [entries, record.id, today])
  const found = useMemo(() => {
    const words = find.replace(/\s+/g, ' ').split(' ').map((w) => w.toLowerCase()).filter(Boolean)
    const has = (e: JournalEntry) => words.some((w) => e.content.toLowerCase().includes(w))
    return words.length ? mine.filter(has) : mine
  }, [mine, find])
  const clientNames = useMemo(() => new Map([[record.id, record.companyName]]), [record.id, record.companyName])

  /** 됐으면 true — 실패하면 false 를 돌려줘서 적던 글을 지우지 않게 한다(D-122) */
  const mutate = async (fn: () => Promise<unknown>, done?: string): Promise<boolean> => {
    try {
      await fn()
    } catch (cause) {
      showToast(cause instanceof Error ? `${cause.message} — 적은 글은 그대로 있습니다.` : '저장하지 못했습니다. 적은 글은 그대로 있습니다.')
      return false
    }
    await load()
    if (done) showToast(done)
    return true
  }

  return (
    <div className="flex flex-col gap-4">
      <QuickCapture
        clients={[record]}
        defaultClientId={record.id}
        onCreate={(input) => mutate(() => createJournalEntry(workspaceId, userId, { ...input, clientId: record.id }), '기록했습니다.')}
        talkTestId="journal-talk"
        onKakao={onKakao && ((text) => onKakao(text))}
        onTalkRecord={
          onCommit &&
          (async (_id, found) => {
            const ok = await onCommit(applyTalk(latest?.() ?? record, found, nowIso())).catch(() => false)
            if (ok) showToast(`${record.companyName}에 기록했어요 — 상황 예시 · 판정을 다시 맞췄어요`)
            return ok
          })
        }
      />
      {onKakao && (
        <button type="button" onClick={() => onKakao()} data-guide="fn-kakao" data-testid="journal-kakao" className="tap t-sub -mt-2 min-h-10 self-start font-semibold text-brand-700 hover:underline">
          카톡 대화 붙여넣기
        </button>
      )}
      {find && !missed && (
        <div className="flex items-center justify-between gap-2" data-testid="journal-find">
          <p className="t-sub min-w-0 [overflow-wrap:anywhere] text-slate-700">'{find}' 이 든 기록 {found.length}개</p>
          <button
            type="button"
            onClick={() =>
              setParams(
                (p) => {
                  const n = new URLSearchParams(p)
                  n.delete('find')
                  return n
                },
                { replace: true },
              )
            }
            className="tap t-sub inline-flex min-h-10 shrink-0 items-center gap-1 px-2 font-semibold text-brand-700 hover:underline"
          >
            <X aria-hidden="true" className="size-4" /> 모두 보기
          </button>
        </div>
      )}
      {missed ? (
        <LoadFailed busy={loading} onRetry={() => void load()} />
      ) : loading && readFor !== workspaceId ? (
        <p className="py-6 text-center text-[0.9375rem] text-slate-500">불러오는 중…</p>
      ) : (
        <JournalList
          entries={found}
          clientNames={clientNames}
          today={today}
          showClient={false}
          onToggleComplete={(e) => mutate(() => updateJournalEntry(e, { completed: !e.completed }))}
          onTogglePin={(e) => mutate(() => updateJournalEntry(e, { pinned: !e.pinned }))}
          onEdit={(e, content) => mutate(() => updateJournalEntry(e, { content }), '수정했습니다.')}
          onDelete={(e) => setPendingDelete(e)}
          emptyTitle={find ? `'${find}' 이 든 업무 일기는 없습니다.` : '이 업체에 대한 기록이 없습니다.'}
          emptyHint="통화·결정·할 일을 남기면 이 업체의 이력이 시간순으로 이어집니다."
        />
      )}
      <ConfirmModal
        open={pendingDelete !== null}
        title="기록 삭제"
        message={pendingDelete?.clientId && ENTRY_SAVED.test(pendingDelete.content) ? '이 글만 지워요(되돌릴 수 없어요). 약속 결과를 적을 때 같이 저장한 회사 정보 · 다음 약속 · 부탁한 서류는 업체 화면에 그대로 있어요.' : '이 기록을 지웁니다. 되돌릴 수 없습니다.'}
        confirmLabel="지우기"
        danger
        onConfirm={() => { const t = pendingDelete; setPendingDelete(null); if (t) void mutate(() => deleteJournalEntry(t), '지웠습니다.') }}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  )
}
