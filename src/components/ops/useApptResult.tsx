/**
 * D-1007 약속 결과 창을 여는 한 길 — 오늘 '업체 약속' · 업체 화면 '다음 약속' · 일정의 약속 줄이 같이 쓴다.
 *
 *  - 창 · 저장 함수는 누를 때 받는다(첫 화면이 무거워지지 않게).
 *  - 저장하면 업체 기록 한 번 + (했어요면) 내 업무 일기 한 줄 · 알림 띠의 [되돌리기] 와 '방금 거 취소해 줘' 가 같은 되돌리기다.
 *  - 대표가 팀장 화면을 볼 때는 열지 않는다(대표 이름의 기록을 팀장 작업공간에 만들지 않는다).
 */
import { Suspense, lazy, useCallback, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useToast } from '../ui/toastContext'
import { useViewingPilot } from '../../auth/osAccess'
import { useSenderLine } from '../layout/useCurrentUser'
import { localDateOf, nowIso } from '../../lib/appClock'
import { errorText } from '../../lib/errorText'
import { forgetUndo, rememberUndo } from '../../services/command/lastUndo'
import { writeDraft } from '../../services/meetingDraft'
import { splitNextTime } from '../../services/clientOpsNextAction'
import { isPlainCall, lastMissId } from '../../services/missed'
import { dueByCall, minutesNow } from '../../services/apptDue'
import { dropCall, holdCall } from '../../lib/callBack'
import type { ClientOpsRecord } from '../../types/clientOps'
import type { ApptInput, ApptOutcome, ApptRef } from '../../services/apptResult'
import type { OutboundNotice } from '../../services/outbound'
import { metLaterQuiet } from './metLater'

const LEFT_TEXT = "약속은 되돌렸어요 — 업무 일기의 '했어요' 줄은 남아 있어요. 필요 없으면 업무 일기에서 지워 주세요"

const ApptResultSheet = lazy(() => import('./ApptResultSheet').then((m) => ({ default: m.ApptResultSheet })))
const MetLetterSheet = lazy(() => import('./MetLetterSheet').then((m) => ({ default: m.MetLetterSheet })))

/**
 * 닫았다 다시 열어도 적던 말이 남게(약속이 바뀌면 새로).
 * D-1063 이 기기에 남긴다 — 차 안에서 길게 말해 두고 전화를 받는 사이 휴대폰이 앱을 정리하면 상담 내용이 통째로 사라졌다.
 * 계정을 바꾸면 다른 자료처럼 그 계정 보관함으로 옮겨지고, 저장하거나 이레가 지나면 지운다.
 */
const DRAFTS = 'axmvp.draft.appt'
const KEEP_MS = 7 * 24 * 60 * 60 * 1000
const mem = new Map<string, string>()
const readAll = (): Record<string, { v: string; at: number }> => {
  try {
    const o = JSON.parse(localStorage.getItem(DRAFTS) ?? '{}') as Record<string, { v: string; at: number }>
    return Object.fromEntries(Object.entries(o).filter(([, x]) => x && typeof x.v === 'string' && Date.now() - x.at < KEEP_MS))
  } catch {
    return {}
  }
}
const drafts = {
  get: (k: string): string | undefined => mem.get(k) ?? readAll()[k]?.v,
  set: (k: string, v: string) => {
    mem.set(k, v)
    try {
      localStorage.setItem(DRAFTS, JSON.stringify({ ...readAll(), [k]: { v, at: Date.now() } }))
    } catch {
      /* 저장 공간이 없으면 이 탭에서만 */
    }
  },
  delete: (k: string) => {
    mem.delete(k)
    try {
      const all = readAll()
      delete all[k]
      if (Object.keys(all).length) localStorage.setItem(DRAFTS, JSON.stringify(all))
      else localStorage.removeItem(DRAFTS)
    } catch {
      /* 무시 */
    }
  },
}
const seenOf = (r: ClientOpsRecord): ApptRef => ({ text: r.nextAction, date: r.nextActionDueDate, missId: lastMissId(r) })
const draftOf = (id: string, a: ApptRef) => `${id}|${a.date}|${a.text}`
/** D-1136 그 고객과 통화하며 적던 말 — 다시 걸어도 · 그사이 통화 약속이 생기거나 바뀌어도 같은 자리에 */
const callDraftOf = (id: string) => `${id}|call`
/** D-1136 약속 없이 건 전화의 이름(services/apptResult CALL_NAME 과 같은 말 — 저장 조각을 미리 받지 않게 여기에도) */
const CALL_NAME = '통화'
/**
 * 지금 건 전화가 잡아 둔 통화 약속인가 — 오늘이거나 지난, 그 고객께 거는 통화로만.
 * 앞날의 정기 통화는 저절로 비우지 않는다(창에서 '이 통화였나요?' 를 켤 때만) · '세무사와 통화 · 서류 오면 연락드리기' 는 내 할 일이다.
 */
const callApptDue = (r: ClientOpsRecord, call: string, today: string): boolean =>
  r.nextActionDueDate <= today && dueByCall(r.nextActionDueDate, r.nextAction, localDateOf(call), minutesNow(new Date(call))) && isPlainCall(r.nextAction, r)
/** 그 전화의 결과를 적을 곳 — 오늘(지난) 통화 약속이면 그 약속, 아니면 약속에 없던 통화(적어 둔 약속은 그대로) */
const callRef = (r: ClientOpsRecord, call: string, today: string): ApptRef => {
  if (callApptDue(r, call, today)) return seenOf(r)
  const day = localDateOf(call)
  return { text: CALL_NAME, date: day && day < today ? day : today, missId: lastMissId(r), call, keep: { text: r.nextAction, date: r.nextActionDueDate } }
}

export function useApptResult(o: {
  workspaceId: string | null
  userId: string | null
  clients: readonly ClientOpsRecord[]
  today: string
  /** 저장된 업체 기록 — 그 화면의 업체 목록을 바꾼다 */
  onClientSaved: (saved: ClientOpsRecord) => void
  /** 업무 일기가 늘거나 줄었을 때 — 그 화면의 일기를 다시 읽는다 */
  onJournal?: () => void
}): {
  enabled: boolean
  open: (clientId: string, opts?: { outcome?: ApptOutcome; to?: { date?: string; time?: string }; /** D-1136 약속에 없던 통화 — 전화 단추를 누른 때(ISO) */ call?: string; /** 방금 다시 읽은 기록 */ record?: ClientOpsRecord }) => void
  /** 그 통화에 적다 만 말이 있나 */
  hasDraft: (record: ClientOpsRecord) => boolean
  /** 그 통화에 적던 말을 버린다(사람이 두 번 눌러 닫았을 때) */
  dropDraft: (clientId: string) => void
  sheet: ReactNode
} {
  const { workspaceId, userId, clients, today, onClientSaved, onJournal } = o
  const { showToast } = useToast()
  const navigate = useNavigate()
  const enabled = useViewingPilot() === null
  const sender = useSenderLine()
  const [target, setTarget] = useState<{ record: ClientOpsRecord; seen: ApptRef; outcome: ApptOutcome | null; to?: { date?: string; time?: string }; why?: string; /** 전화를 누른 날 — 밀린 통화 약속이라도 방금 한 것이다 */ doneOn?: string; /** D-1136 전화하고 돌아와 연 창 — 적던 말은 그 고객의 통화 자리에 */ byCall?: true } | null>(null)

  // D-1134 저장한 뒤 바로 드릴 글 — 낼 것이 없거나(다른 분과의 약속) 세 번 이어서 미룬 분께는 띄우지 않는다
  const [letter, setLetter] = useState<{ record: ClientOpsRecord; notice: OutboundNotice; asked: boolean } | null>(null)
  // 글을 만드는 사이에 [되돌리기] 를 누르면 띄우지 않는다
  const turn = useRef(0)
  const offerLetter = async (record: ClientOpsRecord, asked: boolean) => {
    if (metLaterQuiet() && !asked) return
    const mine = ++turn.current
    try {
      const { metNotice } = await import('../../services/outbound')
      const notice = metNotice(record, today, sender, asked)
      if (notice && mine === turn.current) setLetter({ record, notice, asked })
    } catch {
      // 글을 못 만들어도 결과는 저장됐다 — '보낼 안내' 에서 볼 수 있다
    }
  }

  const open = useCallback(
    (clientId: string, opts?: { outcome?: ApptOutcome; to?: { date?: string; time?: string }; call?: string; record?: ClientOpsRecord }) => {
      if (!enabled) {
        showToast('팀장 화면을 보는 동안에는 약속 결과를 적지 않아요 — 담당자 화면에서 남겨요')
        return
      }
      const record = opts?.record ?? clients.find((c) => c.id === clientId)
      if (!record) return
      if (opts?.call) {
        setTarget({ record, seen: callRef(record, opts.call, today), outcome: opts.outcome ?? null, doneOn: localDateOf(opts.call), byCall: true })
        return
      }
      if (!record.nextAction.trim() && !record.nextActionDueDate) {
        showToast(`${record.companyName}에 적어 둔 약속이 없어요 — 업체 화면 '다음 약속' 에서 정할 수 있어요`)
        return
      }
      setTarget({ record, seen: seenOf(record), outcome: opts?.outcome ?? null, to: opts?.to })
    },
    [enabled, clients, showToast, today],
  )

  const save = async (t: NonNullable<typeof target>, input: ApptInput): Promise<boolean> => {
    try {
      const { saveApptResult } = await import('../../services/apptResult')
      const res = await saveApptResult({ workspaceId, userId, clientId: t.record.id, seen: t.seen, input, today, at: nowIso() })
      onClientSaved(res.record)
      if (res.kind === 'changed') {
        // D-1136 통화를 적는 사이 다음 약속이 새로 적혔다 — 창은 그대로 두고 그 약속을 보여 준 뒤 사람이 다시 누른다
        if (t.seen.call) {
          setTarget({ ...t, record: res.record, seen: { ...t.seen, keep: { text: res.record.nextAction, date: res.record.nextActionDueDate } } })
          showToast('그사이 다음 약속이 바뀌었어요 — 지금 적힌 약속을 보고 다시 눌러 주세요')
          return false
        }
        // 적던 말을 잃지 않게 창은 그대로 — 지금 약속으로 바꿔 보여 주고 사람이 다시 누른다
        const seen = seenOf(res.record)
        if (!seen.text.trim() && !seen.date) {
          showToast('다른 곳에서 이미 정리한 약속이에요 — 적은 말은 복사해서 업무 일기에 남겨 주세요')
          return false
        }
        if (input.outcome === 'done' && input.memo.trim()) drafts.set(t.byCall ? callDraftOf(t.record.id) : draftOf(t.record.id, seen), input.memo)
        // 옮길 날 · 까닭도 그대로 들고 간다
        const to = (input.outcome === 'moved' || input.outcome === 'missed') && input.next ? { date: input.next.date, time: splitNextTime(input.next.text).time } : undefined
        setTarget({ record: res.record, seen, byCall: t.byCall, doneOn: t.byCall && t.doneOn, outcome: input.outcome, to, why: input.outcome === 'done' ? '' : input.memo })
        showToast('약속이 그사이 바뀌었어요 — 창 맨 위의 지금 약속이 맞으면 다시 눌러 주세요')
        return false
      }
      // 다시 걸었는데 안 받으셨다고 적은 것이다 — 앞 통화에서 적다 만 말은 그대로 두고 이어서 묻는다
      const unfinished = !!t.byCall && input.outcome === 'missed' && !!drafts.get(callDraftOf(t.record.id))?.trim()
      if (!unfinished) drafts.delete(t.byCall ? callDraftOf(t.record.id) : draftOf(t.record.id, t.seen))
      // 다른 약속을 정리했다고 통화하며 적던 말까지 잊지 않는다 — 그 통화를 적었거나, 적던 말 없이 통화 약속을 닫았을 때만
      if ((t.byCall && !unfinished) || (!t.byCall && isPlainCall(t.seen.text, t.record) && !drafts.get(callDraftOf(t.record.id))?.trim())) dropCall(t.record.id)
      if (res.kind === 'already') {
        showToast(res.done)
        return true
      }
      if (input.outcome === 'done') onJournal?.()
      const undo = async () => {
        turn.current += 1
        const back = await res.undo()
        setLetter(null)
        onClientSaved(back.record)
        onJournal?.()
        return back.journalLeft
      }
      const again = async () => {
        if (await undo()) showToast(LEFT_TEXT)
      }
      rememberUndo(`약속 결과 — ${res.done}`, again)
      showToast(res.done, {
        label: '되돌리기',
        onClick: () => {
          forgetUndo(again)
          void undo().then(
            (left) => showToast(left ? LEFT_TEXT : '되돌렸어요'),
            (cause) => showToast(errorText(cause, '되돌리지 못했어요 — 업체 화면에서 고쳐 주세요')),
          )
        },
      })
      if (input.outcome === 'done') void offerLetter(res.record, !!input.letter)
      return true
    } catch (cause) {
      showToast(errorText(cause, '결과를 저장하지 못했어요 — 적은 말은 그대로예요. 다시 눌러 주세요'))
      return false
    }
  }

  const sheet = target ? (
    <Suspense fallback={null}>
      <ApptResultSheet
        key={`${draftOf(target.record.id, target.seen)}|${target.seen.call ?? ''}`}
        record={target.record}
        workspaceId={workspaceId}
        seen={target.seen}
        today={today}
        initial={target.outcome}
        initialTo={target.to}
        initialWhy={target.why}
        initialDone={target.doneOn}
        sender={sender}
        draft={(target.byCall && drafts.get(callDraftOf(target.record.id))) || drafts.get(draftOf(target.record.id, target.seen)) || ''}
        onDraft={(v) => {
          const k = target.byCall ? callDraftOf(target.record.id) : draftOf(target.record.id, target.seen)
          if (v.trim()) {
            drafts.set(k, v)
            if (target.byCall) holdCall(target.record.id)
          } else drafts.delete(k)
        }}
        onSave={(input) => save(target, input)}
        onContract={(path) => navigate(path)}
        onDetail={(round, memo) => {
          if (memo.trim()) writeDraft(target.record.id, round, memo)
          setTarget(null)
          navigate(`/sales/meeting?client=${encodeURIComponent(target.record.id)}&round=${round}`)
        }}
        onClose={() => setTarget(null)}
      />
    </Suspense>
  ) : letter ? (
    <Suspense fallback={null}>
      <MetLetterSheet asked={letter.asked} record={letter.record} notice={letter.notice} workspaceId={workspaceId} me={userId ?? ''} today={today} onSaved={onClientSaved} onClose={() => setLetter(null)} />
    </Suspense>
  ) : null

  return { enabled, open, hasDraft: (r) => !!drafts.get(callDraftOf(r.id))?.trim(), dropDraft: (id) => drafts.delete(callDraftOf(id)), sheet }
}
