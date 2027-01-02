/**
 * D-1031 카톡 대화 창을 여는 한 길 — 오늘(대화창에 붙여 넣기) · 업체 화면(업무 일기) · AI 비서가 같이 쓴다.
 * 창 · 저장 함수는 누를 때 받는다. 대표가 팀장 화면을 볼 때는 열지 않는다(대표 이름의 기록을 팀장 작업공간에 만들지 않는다).
 */
import { Suspense, lazy, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useToast } from '../ui/toastContext'
import { useViewingPilot } from '../../auth/osAccess'
import { UNNAMED_PILOT, UNNAMED_USER, useCurrentUser } from '../layout/useCurrentUser'
import { nowIso } from '../../lib/appClock'
import { errorText } from '../../lib/errorText'
import { forgetUndo, rememberUndo } from '../../services/command/lastUndo'
import { handDocsTo } from '../../services/docHandoff'
import type { KakaoInput } from '../../services/kakaoSave'
import type { ClientOpsRecord } from '../../types/clientOps'
import { useAnswers } from './useAnswers'

const KakaoSheet = lazy(() => import('./KakaoSheet').then((m) => ({ default: m.KakaoSheet })))
const KEPT = '되돌렸어요 — 그 뒤에 고친 다음 약속은 그대로 두었어요'
const LEFT = '업체 기록은 되돌렸어요 — 업무 일기 · 할 일 줄은 남아 있어요. 필요 없으면 업무 일기에서 지워 주세요'

export function useKakao(o: {
  workspaceId: string | null
  userId: string | null
  clients: readonly ClientOpsRecord[]
  today: string
  onClientSaved: (saved: ClientOpsRecord) => void
  onJournal?: () => void
}): { enabled: boolean; open: (text?: string, clientId?: string | null) => boolean; sheet: ReactNode } {
  const { workspaceId, userId, clients, today, onClientSaved, onJournal } = o
  const { showToast } = useToast()
  const navigate = useNavigate()
  const enabled = useViewingPilot() === null
  // 카톡에 뜨는 내 이름 — 회사 이름을 붙이지 않은 이름만
  const { name } = useCurrentUser()
  const me = name === UNNAMED_PILOT || name === UNNAMED_USER || name === 'Pilot' ? '' : name
  const { open: openAnswers, close: closeAnswers, sheet: answersSheet } = useAnswers(workspaceId)
  const [target, setTarget] = useState<{ text: string; clientId: string | null; n: number } | null>(null)

  // 업체 화면은 그 업체만 안다 — 다른 업체 분과 나눈 대화를 붙였을 때 알아보게 창을 열 때 목록을 받는다
  const [others, setOthers] = useState<readonly ClientOpsRecord[] | null>(null)
  const alone = !!target && clients.length <= 1
  useEffect(() => {
    if (!alone) return
    let alive = true
    void import('../../services/clientOpsService')
      .then((m) => m.listClients(workspaceId))
      .then(
        (list) => alive && setOthers(list),
        () => alive && setOthers([]),
      )
    return () => {
      alive = false
    }
  }, [alone, workspaceId])
  const known = useMemo(() => (alone && others ? [...clients, ...others.filter((x) => !clients.some((c) => c.id === x.id))] : clients), [alone, others, clients])

  const open = useCallback(
    (text = '', clientId: string | null = null): boolean => {
      if (!enabled) {
        showToast('팀장 화면을 보는 동안에는 대화를 적지 않아요 — 담당자 화면에서 남겨요')
        return false
      }
      // 앞 대화에서 열어 둔 '하던 답' 이 다음 고객의 창 위에 다시 뜨지 않게
      closeAnswers()
      setTarget((t) => ({ text, clientId, n: (t?.n ?? 0) + 1 }))
      return true
    },
    [enabled, showToast, closeAnswers],
  )

  const save = async (clientId: string, input: KakaoInput): Promise<boolean> => {
    const n = target?.n
    try {
      const { saveKakao } = await import('../../services/kakaoSave')
      const res = await saveKakao({ workspaceId, userId, clientId, input, today, at: nowIso() })
      onClientSaved(res.record)
      onJournal?.()
      const undo = async () => {
        const back = await res.undo()
        // '받은 파일 넣기' 걸음이 열려 있으면 닫는다 — 거둔 대화를 적어 뒀다고 하지 않게
        setTarget((t) => (t?.n === n ? null : t))
        onClientSaved(back.record)
        onJournal?.()
        return back.keptAppt ? KEPT : back.left ? LEFT : ''
      }
      const again = async () => {
        const more = await undo()
        if (more) showToast(more)
      }
      rememberUndo('카톡 대화 기록', again)
      showToast(`${res.record.companyName} — ${res.done}`, {
        label: '되돌리기',
        onClick: () => {
          forgetUndo(again)
          void undo().then(
            (more) => showToast(more || '되돌렸어요'),
            (cause) => showToast(errorText(cause, '되돌리지 못했어요 — 업체 화면에서 고쳐 주세요')),
          )
        },
      })
      return true
    } catch (cause) {
      showToast(errorText(cause, '대화를 저장하지 못했어요 — 붙여 넣은 글은 그대로예요. 다시 눌러 주세요'))
      return false
    }
  }

  /** 카톡으로 받은 파일 → 그 업체 서류 올리기(대화창에 붙인 서류와 같은 길) */
  const putFiles = (clientId: string, files: File[]) => {
    handDocsTo(clientId, files.map((file) => ({ file })))
    navigate(`/ops/clients/${encodeURIComponent(clientId)}`)
  }
  const laterFiles = async (clientId: string, files: readonly string[]): Promise<boolean> => {
    try {
      const [{ filesTodoText, KAKAO_TODO }, { createJournalEntry, listJournalFor }, { addDaysLocal }] = await Promise.all([import('../../services/kakaoSave'), import('../../services/journalService'), import('../../services/clientOpsNextAction')])
      const content = filesTodoText(files)
      const had = await listJournalFor(workspaceId, clientId, KAKAO_TODO)
      // 답을 못 받고 다시 눌러도 한 줄
      if (!had.some((e) => !e.completed && e.content === content)) await createJournalEntry(workspaceId, userId, { content, entryType: 'follow_up', entryDate: today, dueDate: addDaysLocal(today, 1), clientId, serviceKey: KAKAO_TODO })
      onJournal?.()
      showToast('내일 할 일에 넣었어요 — 카톡으로 받은 서류 넣기')
      return true
    } catch (cause) {
      showToast(errorText(cause, '할 일을 넣지 못했어요 — 다시 눌러 주세요'))
      return false
    }
  }

  const sheet = target ? (
    <Suspense fallback={null}>
      <KakaoSheet key={target.n} onAnswers={openAnswers} clients={known} loading={alone && others === null} clientId={target.clientId} text={target.text} me={me} today={today} workspaceId={workspaceId} onSave={save} onFiles={putFiles} onFilesLater={laterFiles} onClose={() => {
          closeAnswers()
          setTarget(null)
        }} />
      {answersSheet}
    </Suspense>
  ) : null

  return { enabled, open, sheet }
}
