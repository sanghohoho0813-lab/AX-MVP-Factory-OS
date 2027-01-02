/**
 * D-1136 전화하고 돌아오면 — '통화하셨어요?' 한 줄과 그 통화의 결과 창(약속 결과와 같은 창 · 같은 저장).
 *
 *  - 걸었다고 단정하지 않는다: 통화했어요 · 안 받으셨어요 · 닫기(안 걸었으면).
 *  - 이 작업공간에서 못 찾는 업체(다른 계정 · 지운 업체)면 아무 말 없이 잊는다.
 *  - 저장한 기록은 업체 기록의 저장 소식으로 뒤의 화면(오늘 · 고객 관리 · 영업 보드 · 업체)이 스스로 바꿔 끼운다.
 */
import { createPortal } from 'react-dom'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { PhoneCall, X } from 'lucide-react'
import { todayLocalDate } from '../../lib/appClock'
import { dropCall, type CallBack } from '../../lib/callBack'
import { readClientNow } from '../../services/clientOpsService'
import type { ClientOpsRecord } from '../../types/clientOps'
import { useApptResult } from './useApptResult'

const btn = 'tap t-body min-h-11 flex-1 cursor-pointer rounded-(--radius-control) border px-3 font-semibold break-keep'

export function CallBackHost({ call, workspaceId, userId }: { call: CallBack; workspaceId: string | null; userId: string | null }) {
  const [found, setFound] = useState<{ at: number; record: ClientOpsRecord } | null>(null)
  /** 답했거나 닫은 통화 */
  const [gone, setGone] = useState(0)
  const today = todayLocalDate()
  const record = found?.at === call.at ? found.record : null
  const appt = useApptResult({
    workspaceId,
    userId,
    clients: useMemo(() => (found ? [found.record] : []), [found]),
    today,
    onClientSaved: useCallback((saved: ClientOpsRecord) => setFound((f) => (f && f.record.id === saved.id ? { ...f, record: saved } : f)), []),
  })
  const { enabled, open, sheet } = appt

  useEffect(() => {
    let alive = true
    readClientNow(workspaceId, call.id).then(
      (r) => {
        if (!alive) return
        if (r && !r.archivedAt) setFound({ at: call.at, record: r })
        else dropCall(call.id)
      },
      // 못 읽었으면 다음에 돌아올 때 다시
      () => undefined,
    )
    return () => {
      alive = false
    }
  }, [workspaceId, call.id, call.at])

  const answer = (outcome: 'done' | 'missed') => {
    setGone(call.at)
    dropCall(call.id)
    open(call.id, { outcome, call: new Date(call.at).toISOString() })
  }
  const show = enabled && !!record && gone !== call.at && !sheet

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
              <strong className="font-semibold">{record.companyName}</strong> — 통화하셨어요?
            </p>
            <button
              type="button"
              aria-label="닫기 — 전화하지 않았어요"
              onClick={() => {
                setGone(call.at)
                dropCall(call.id)
              }}
              data-testid="call-back-close"
              className="tap -mt-1.5 -mr-1.5 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-(--radius-control) text-slate-500 hover:bg-slate-100"
            >
              <X aria-hidden="true" className="size-5" />
            </button>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => answer('done')} data-testid="call-back-done" data-guide="fn-appt-result" className={`${btn} border-brand-600 text-brand-700 hover:bg-brand-50`}>
              들은 말 적기
            </button>
            <button type="button" onClick={() => answer('missed')} data-testid="call-back-missed" className={`${btn} border-slate-300 text-slate-700 hover:bg-slate-50`}>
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
