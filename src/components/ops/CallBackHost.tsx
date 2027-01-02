/**
 * D-1136 전화하고 돌아오면 — '통화하셨어요?' 한 줄과 그 통화의 결과 창(약속 결과와 같은 창 · 같은 저장).
 *
 *  - 걸었다고 단정하지 않는다: 통화했어요 · 안 받으셨어요 · 닫기(안 걸었으면).
 *  - 이 작업공간에서 못 찾는 업체(다른 계정 · 지운 업체)면 아무 말 없이 잊는다.
 *  - 저장한 기록은 업체 기록의 저장 소식으로 뒤의 화면(오늘 · 고객 관리 · 영업 보드 · 업체)이 스스로 바꿔 끼운다.
 */
import { createPortal } from 'react-dom'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { PhoneCall, X } from 'lucide-react'
import { todayLocalDate } from '../../lib/appClock'
import { hasOpenLayer, watchLayers } from '../../lib/backToClose'
import { dropCall, type CallBack } from '../../lib/callBack'
import { readClientNow } from '../../services/clientOpsService'
import type { ClientOpsRecord } from '../../types/clientOps'
import { useApptResult } from './useApptResult'

const btn = 'tap t-body min-h-11 flex-1 cursor-pointer rounded-(--radius-control) border px-3 font-semibold break-keep'

export function CallBackHost({ call, live, workspaceId, userId }: { call: CallBack; /** 아직 물을 통화인가 — 적었거나 닫았으면 줄은 내리고 창(바로 드릴 글)만 남긴다 */ live: boolean; workspaceId: string | null; userId: string | null }) {
  const [found, setFound] = useState<{ at: number; record: ClientOpsRecord } | null>(null)
  /** 적다 만 말이 있는데 닫으려 했다 — 한 번 더 */
  const [sure, setSure] = useState(0)
  const today = todayLocalDate()
  const record = found?.at === call.at ? found.record : null
  const appt = useApptResult({
    workspaceId,
    userId,
    clients: useMemo(() => (found ? [found.record] : []), [found]),
    today,
    onClientSaved: useCallback((saved: ClientOpsRecord) => setFound((f) => (f && f.record.id === saved.id ? { ...f, record: saved } : f)), []),
  })
  const { enabled, open, hasDraft, dropDraft, sheet } = appt

  const ready = !!record
  useEffect(() => {
    if (!live || ready) return
    let alive = true
    const load = () =>
      readClientNow(workspaceId, call.id).then(
        (r) => {
          if (!alive) return
          if (r && !r.archivedAt) setFound({ at: call.at, record: r })
          else dropCall(call.id)
        },
        // 못 읽었으면 다시 이어지거나 돌아올 때 한 번 더
        () => undefined,
      )
    const again = () => void (document.visibilityState === 'visible' && load())
    void load()
    window.addEventListener('online', again)
    document.addEventListener('visibilitychange', again)
    return () => {
      alive = false
      window.removeEventListener('online', again)
      document.removeEventListener('visibilitychange', again)
    }
  }, [workspaceId, call.id, call.at, live, ready])

  const iso = new Date(call.at).toISOString()
  const opening = useRef(false)
  const answer = async (outcome: 'done' | 'missed') => {
    if (!record || opening.current) return
    opening.current = true
    try {
      // 줄이 떠 있는 사이 다음 약속이 바뀌었을 수 있다 — 지금 기록으로 연다(못 읽으면 아는 것으로 · 저장할 때 또 견준다)
      const now = (await readClientNow(workspaceId, call.id).catch(() => null)) ?? record
      setFound({ at: call.at, record: now })
      // 적기 전에는 잊지 않는다 — 창을 닫으면 이 줄이 다시 뜬다(저장하면 창이 잊는다)
      open(call.id, { outcome, call: iso, record: now })
    } finally {
      opening.current = false
    }
  }
  const close = () => {
    if (drafted && sure !== call.at) return setSure(call.at)
    // 버리겠다고 한 말이 다음 통화에 다시 나오지 않게
    if (drafted) dropDraft(call.id)
    dropCall(call.id)
  }
  // 다른 창이 열려 있으면 비켜 있는다 — 휴대폰에서 그 창의 [저장] · [보냈어요] 를 가린다. 닫으면 다시 묻는다
  const covered = useSyncExternalStore(watchLayers, hasOpenLayer)
  const show = live && enabled && !!record && !sheet && !covered
  const drafted = show && !!record && hasDraft(record)

  return (
    <>
      {show && record && (
        <div
          role="status"
          data-testid="call-back"
          className="no-print fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] z-[55] mx-auto flex max-w-md flex-col gap-2 rounded-(--radius-card) border border-slate-300 bg-white p-3 shadow-(--shadow-overlay) lg:bottom-6"
        >
          <div className="flex items-start gap-2">
            <PhoneCall aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-brand-700" />
            <p className="t-body min-w-0 flex-1 break-keep text-slate-800 [overflow-wrap:anywhere]">
              <strong className="font-semibold">{record.companyName}</strong> — {drafted ? '통화한 말을 적다 마셨어요' : '통화하셨어요?'}
            </p>
            <button
              type="button"
              aria-label={drafted ? '닫기 — 적던 말은 버려요' : '닫기 — 전화하지 않았어요'}
              onClick={close}
              data-testid="call-back-close"
              className="tap -mt-1.5 -mr-1.5 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-(--radius-control) text-slate-500 hover:bg-slate-100"
            >
              <X aria-hidden="true" className="size-5" />
            </button>
          </div>
          {drafted && sure === call.at && (
            <p className="t-sub break-keep text-rose-700" data-testid="call-back-sure">
              적던 말은 사라져요 — 한 번 더 누르면 닫아요
            </p>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={() => void answer('done')} data-testid="call-back-done" data-guide="fn-appt-result" className={`${btn} border-brand-600 text-brand-700 hover:bg-brand-50`}>
              {drafted ? '이어서 적기' : '들은 말 적기'}
            </button>
            <button type="button" onClick={() => void answer('missed')} data-testid="call-back-missed" className={`${btn} border-slate-300 text-slate-700 hover:bg-slate-50`}>
              안 받으셨어요
            </button>
          </div>
        </div>
      )}
      {/* body 로 옮겨 그린다 — '보낼 안내' 처럼 이미 열린 판(그것도 body 에 그린다) 뒤에 숨지 않게 */}
      {sheet && createPortal(sheet, document.body)}
    </>
  )
}
