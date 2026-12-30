/**
 * D-1021 이번 달 한 일 알리기를 여는 한 길 — 오늘(안부 챙길 계약 고객) · 업체 화면([더보기] · 지금 할 것 · `?news=1`)이 같이 쓴다.
 * D-1054 진행 상황 알리기(ym = 'now' · `?news=now`)도 같은 창 · 같은 저장.
 * 창은 누를 때 받는다. 대표가 팀장 화면을 볼 때는 열지 않는다(업무 일기는 본인 것만 읽힌다).
 */
import { Suspense, lazy, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useIsPilot, useViewingPilot } from '../../auth/osAccess'
import { nowIso, todayLocalDate } from '../../lib/appClock'
import { errorText } from '../../lib/errorText'
import { editClient } from '../../services/clientOpsService'
import { NOW_YM, isNowNews, monthNewsDue, monthWord, newsMonthNow, progressDue, withNewsSkipped, withoutNewsSkipped } from '../../services/monthNews'
import type { ContactTouch } from '../../services/recontact'
import type { ClientOpsRecord } from '../../types/clientOps'
import { useToast } from '../ui/toastContext'

const MonthNewsSheet = lazy(() => import('./MonthNewsSheet').then((m) => ({ default: m.MonthNewsSheet })))
const MonthNewsList = lazy(() => import('./MonthNewsSheet').then((m) => ({ default: m.MonthNewsList })))

export interface NewsDue {
  ym: string
  clients: ClientOpsRecord[]
}
const NO_CLIENTS: ClientOpsRecord[] = []

/** 한 일을 알릴 때인 업체 — 고객 화면으로 월간 보고를 드리는 업체(대표 계정의 활성 연결)는 그쪽에서 챙긴다 */
export function useMonthNewsDue(records: readonly ClientOpsRecord[], today: string, workspaceId: string | null): NewsDue {
  const viewing = useViewingPilot() !== null
  return useUnlinked(useMemo(() => (viewing ? { ym: '', clients: NO_CLIENTS } : monthNewsDue(records, today)), [records, today, viewing]), workspaceId)
}

/** D-1054 맡은 일이 진행 중인데 2주째 소식을 안 전한 업체 — touch = 업무 일기에서 읽은 마지막 이야기(읽기 전이면 아무 곳도 없다) */
export function useProgressDue(records: readonly ClientOpsRecord[], today: string, workspaceId: string | null, touch: ReadonlyMap<string, ContactTouch> | null | undefined): NewsDue {
  const viewing = useViewingPilot() !== null
  return useUnlinked(useMemo(() => ({ ym: NOW_YM, clients: viewing ? NO_CLIENTS : progressDue(records, today, touch).map((d) => d.client) }), [records, today, touch, viewing]), workspaceId)
}

function useUnlinked(due: NewsDue, workspaceId: string | null): NewsDue {
  const pilot = useIsPilot()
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
  /** dues = 지금 챙길 곳(보내거나 넘기면 줄어든다) — 달마다 한 일 · 진행 상황 */
  sheet: (...dues: { ym: string; clients: readonly ClientOpsRecord[] }[]) => ReactNode
} {
  const { workspaceId, onSaved } = o
  const enabled = useViewingPilot() === null
  const { showToast } = useToast()
  const [one, setOne] = useState<{ record: ClientOpsRecord; ym: string } | null>(null)
  /** 목록을 편 갈래(달 · 'now') */
  const [list, setList] = useState('')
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
      else setList(due.ym)
    },
    [enabled],
  )
  const skip = async (record: ClientOpsRecord, ym: string) => {
    try {
      onSaved(await editClient(workspaceId, record.id, (r) => withNewsSkipped(r, ym, nowIso())))
      setOne(null)
      showToast(isNowNews(ym) ? `${record.companyName} — 2주 뒤에 다시 알려 드릴게요` : `${record.companyName} — ${monthWord(ym)}은 넘겼어요`, {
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
  const sheet = (...dues: { ym: string; clients: readonly ClientOpsRecord[] }[]) => (
    <Suspense fallback={null}>
      {dues.map((due) => list && list === due.ym && !one && <MonthNewsList key={due.ym} clients={due.clients} ym={due.ym} onPick={(r) => setOne({ record: r, ym: due.ym })} onClose={() => setList('')} />)}
      {one && (
        <MonthNewsSheet
          key={`${one.record.id}|${one.ym}`}
          record={one.record}
          ym={one.ym}
          today={todayLocalDate()}
          workspaceId={workspaceId}
          onSaved={onSaved}
          onSkip={dues.some((due) => due.ym === one.ym && due.clients.some((c) => c.id === one.record.id)) ? () => void skip(one.record, one.ym) : undefined}
          onClose={() => setOne(null)}
        />
      )}
    </Suspense>
  )
  return { enabled, open, openDue, sheet }
}
