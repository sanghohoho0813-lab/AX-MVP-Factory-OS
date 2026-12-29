/**
 * D-1021 이번 달 한 일 알리기를 여는 한 길 — 오늘(안부 챙길 계약 고객) · 업체 화면([더보기] · 지금 할 것 · `?news=1`)이 같이 쓴다.
 * 창은 누를 때 받는다. 대표가 팀장 화면을 볼 때는 열지 않는다(업무 일기는 본인 것만 읽힌다).
 */
import { Suspense, lazy, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useIsPilot, useViewingPilot } from '../../auth/osAccess'
import { nowIso, todayLocalDate } from '../../lib/appClock'
import { errorText } from '../../lib/errorText'
import { editClient } from '../../services/clientOpsService'
import { monthNewsDue, monthWord, newsMonthNow, withNewsSkipped, withoutNewsSkipped } from '../../services/monthNews'
import type { ClientOpsRecord } from '../../types/clientOps'
import { useToast } from '../ui/toastContext'

const MonthNewsSheet = lazy(() => import('./MonthNewsSheet').then((m) => ({ default: m.MonthNewsSheet })))
const MonthNewsList = lazy(() => import('./MonthNewsSheet').then((m) => ({ default: m.MonthNewsList })))

/** 한 일을 알릴 때인 업체 — 고객 화면으로 월간 보고를 드리는 업체(대표 계정의 활성 연결)는 그쪽에서 챙긴다 */
export function useMonthNewsDue(records: readonly ClientOpsRecord[], today: string, workspaceId: string | null): { ym: string; clients: ClientOpsRecord[] } {
  const pilot = useIsPilot()
  const viewing = useViewingPilot() !== null
  const due = useMemo(() => (viewing ? { ym: '', clients: [] } : monthNewsDue(records, today)), [records, today, viewing])
  const ask = !pilot && due.clients.length > 0
  const [linked, setLinked] = useState<{ ws: string | null; ids: Set<string> } | null>(null)
  useEffect(() => {
    if (!ask) return
    let alive = true
    void (async () => {
      let ids = new Set<string>()
      try {
        const m = await import('../../services/customerBridgeService')
        ids = new Set((await m.listLinks(workspaceId)).filter((l) => l.status === 'active').map((l) => l.operationsClientId))
      } catch {
        /* 못 읽으면 가리지 않는다 — 안 챙기는 것보다 한 번 더 보이는 쪽 */
      }
      if (alive) setLinked({ ws: workspaceId, ids })
    })()
    return () => {
      alive = false
    }
  }, [ask, workspaceId])
  return useMemo(() => {
    if (!ask) return due
    if (!linked || linked.ws !== workspaceId) return { ym: due.ym, clients: [] }
    return { ym: due.ym, clients: due.clients.filter((c) => !linked.ids.has(c.id)) }
  }, [ask, due, linked, workspaceId])
}

export function useMonthNews(o: { workspaceId: string | null; onSaved: (saved: ClientOpsRecord) => void }): {
  enabled: boolean
  /** 업체 하나 — ym 을 주지 않으면 챙길 달 */
  open: (record: ClientOpsRecord, ym?: string) => void
  /** 여러 곳 — 한 곳이면 바로 그 창 */
  openDue: (due: { ym: string; clients: readonly ClientOpsRecord[] }) => void
  /** due = 지금 챙길 곳(보내거나 넘기면 줄어든다) */
  sheet: (due?: { ym: string; clients: readonly ClientOpsRecord[] }) => ReactNode
} {
  const { workspaceId, onSaved } = o
  const enabled = useViewingPilot() === null
  const { showToast } = useToast()
  const [one, setOne] = useState<{ record: ClientOpsRecord; ym: string } | null>(null)
  const [list, setList] = useState(false)
  const open = useCallback(
    (record: ClientOpsRecord, ym?: string) => {
      if (enabled) setOne({ record, ym: ym ?? newsMonthNow(record, todayLocalDate()) })
    },
    [enabled],
  )
  const openDue = useCallback(
    (due: { ym: string; clients: readonly ClientOpsRecord[] }) => {
      if (!enabled || !due.clients.length) return
      if (due.clients.length === 1) setOne({ record: due.clients[0], ym: due.ym })
      else setList(true)
    },
    [enabled],
  )
  const skip = async (record: ClientOpsRecord, ym: string) => {
    try {
      onSaved(await editClient(workspaceId, record.id, (r) => withNewsSkipped(r, ym, nowIso())))
      setOne(null)
      showToast(`${record.companyName} — ${monthWord(ym)}은 넘겼어요`, {
        label: '되돌리기',
        onClick: () => {
          editClient(workspaceId, record.id, (r) => withoutNewsSkipped(r, ym)).then(
            (r) => {
              onSaved(r)
              showToast('되돌렸어요')
            },
            () => showToast('되돌리지 못했어요 — 다시 눌러 주세요'),
          )
        },
      })
    } catch (cause) {
      showToast(errorText(cause, '저장하지 못했어요 — 다시 눌러 주세요'))
    }
  }
  const sheet = (due?: { ym: string; clients: readonly ClientOpsRecord[] }) => (
    <Suspense fallback={null}>
      {list && !one && due && <MonthNewsList clients={due.clients} ym={due.ym} onPick={(r) => setOne({ record: r, ym: due.ym })} onClose={() => setList(false)} />}
      {one && (
        <MonthNewsSheet
          key={`${one.record.id}|${one.ym}`}
          record={one.record}
          ym={one.ym}
          today={todayLocalDate()}
          workspaceId={workspaceId}
          onSaved={onSaved}
          onSkip={due?.ym === one.ym && due.clients.some((c) => c.id === one.record.id) ? () => void skip(one.record, one.ym) : undefined}
          onClose={() => setOne(null)}
        />
      )}
    </Suspense>
  )
  return { enabled, open, openDue, sheet }
}
