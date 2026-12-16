/**
 * D-976 고객 문의 카드(상담신청함 · 오늘)에 '답변 칸으로 가는 길' 을 붙인다.
 *
 * 고객이 고객 화면에서 보낸 문의는 두 곳에 남는다 — 상담신청함의 카드(customer_events)와 업체 › 고객 플랫폼 탭의 문의(portal_requests).
 * 예전에는 카드에서 [처리 완료] 를 눌러도 고객에게 답은 가지 않았고, 답할 곳으로 가는 길도 없었다.
 *   - pending: 카드의 문의 id 로 '아직 답이 없는지' 를 읽어 알려 준다. 아직 못 읽었으면 false(모르는 것을 '답 없음' 이라고 하지 않는다 — 주 단추만 안 뜬다).
 *     다시 읽는 동안에는 앞 값을 그대로 둔다(카드 하나가 바뀔 때마다 다른 카드가 깜빡이지 않게).
 *   - verify: [처리 완료] 를 누른 그 순간 그 문의 하나를 다시 읽는다 — 읽기 전 · 읽기 실패 · 다른 기기에서 그 사이 답한 경우에도 묻는 말이 사실과 맞게.
 *   - onCloseWithout: [답변 없이 완료] — 아직 답변 대기인 문의만 '해결' 로 닫고 카드도 닫는다(전화로 답한 경우 — 두 곳이 같이 닫힌다).
 *     도는 동안에는 그 카드의 단추를 잠근다(busy). 문의는 바뀌었는데 카드만 못 닫았으면 그렇다고 알린다.
 * 대표가 팀장 화면을 보는 중에는 [답변 없이 완료] 를 주지 않는다(남의 작업공간 문의를 대신 닫지 않는다).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CustomerEvent } from '../../types/bridge'
import { isOpenEvent, openRequestIdsAmong, requestAnswerPath, requestIdOfEvent, resolveRequestById, updateEvent } from '../../services/customerBridgeService'
import { useViewingPilot } from '../../auth/osAccess'
import { errorText } from '../../lib/errorText'
import type { EventAnswer } from './EventCard'

interface Known {
  ws: string
  /** 물어본 문의 id */
  asked: Set<string>
  /** 그 가운데 아직 답이 없는 것 */
  open: Set<string>
}

export function useRequestAnswers(
  workspaceId: string | null,
  events: readonly CustomerEvent[],
  opts: { onClosed: (updated: CustomerEvent, text: string) => void; onError: (text: string) => void },
): (event: CustomerEvent) => EventAnswer | null {
  const viewing = useViewingPilot() !== null
  const ws = workspaceId ?? ''
  // 열려 있는 문의 카드가 바뀔 때만 다시 읽는다(카드가 없으면 읽지 않는다)
  const key = useMemo(
    () => [...new Set(events.filter((e) => isOpenEvent(e) && e.operationsClientId && requestIdOfEvent(e)).map(requestIdOfEvent))].sort().join(','),
    [events],
  )
  const [known, setKnown] = useState<Known>({ ws: '', asked: new Set(), open: new Set() })
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set())
  const busyRef = useRef(new Set<string>())
  useEffect(() => {
    if (!key) return
    let alive = true
    const ids = key.split(',')
    openRequestIdsAmong(workspaceId, ids)
      .then((open) => alive && setKnown({ ws, asked: new Set(ids), open }))
      // 못 읽으면 앞 값 그대로 — 새 카드는 '모름' 으로 남고, 누르는 순간 verify 가 다시 읽는다
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [workspaceId, ws, key])
  const mark = useCallback(
    (rid: string, open: boolean) =>
      setKnown((k) => {
        const base = k.ws === ws ? k : { ws, asked: new Set<string>(), open: new Set<string>() }
        const asked = new Set(base.asked).add(rid)
        const next = new Set(base.open)
        if (open) next.add(rid)
        else next.delete(rid)
        return { ws, asked, open: next }
      }),
    [ws],
  )
  const { onClosed, onError } = opts
  return useCallback(
    (event: CustomerEvent): EventAnswer | null => {
      const rid = requestIdOfEvent(event)
      if (!rid || !event.operationsClientId || !isOpenEvent(event)) return null
      const closeWithout = async () => {
        if (busyRef.current.has(rid)) return
        busyRef.current.add(rid)
        setBusy(new Set(busyRef.current))
        try {
          let req: Awaited<ReturnType<typeof resolveRequestById>>
          try {
            req = await resolveRequestById(workspaceId, rid)
          } catch (cause) {
            onError(errorText(cause, '닫지 못했어요 — 잠시 뒤 다시 눌러 주세요.'))
            return
          }
          mark(rid, false)
          try {
            const updated = await updateEvent(event, { status: 'resolved' })
            onClosed(
              updated,
              !req ? '그 문의는 이미 지워져 있어 카드만 닫았어요.' : req.status === 'answered' ? '그 사이 답변이 달린 문의예요 — 카드만 닫았어요.' : '답변 없이 완료로 닫았어요 — 고객 화면에는 해결로 보여요.',
            )
          } catch {
            onError(req && req.status !== 'answered' ? '문의는 해결로 바꿨어요 — 상담신청함 카드는 닫지 못했어요. [처리 완료] 를 다시 눌러 주세요.' : '카드를 닫지 못했어요 — 잠시 뒤 다시 눌러 주세요.')
          }
        } finally {
          busyRef.current.delete(rid)
          setBusy(new Set(busyRef.current))
        }
      }
      return {
        to: requestAnswerPath(event.operationsClientId, rid),
        pending: known.ws === ws && known.asked.has(rid) && known.open.has(rid),
        busy: busy.has(rid),
        verify: async () => {
          try {
            const open = (await openRequestIdsAmong(workspaceId, [rid])).has(rid)
            mark(rid, open)
            return open
          } catch (cause) {
            onError(errorText(cause, '문의에 답변이 있는지 읽지 못했어요 — 잠시 뒤 다시 눌러 주세요.'))
            return null
          }
        },
        onCloseWithout: viewing ? undefined : () => void closeWithout(),
      }
    },
    [known, busy, ws, workspaceId, viewing, mark, onClosed, onError],
  )
}
