/**
 * D-1044 오늘 — 새해 · 설 · 추석 앞에만 보이는 '새해 인사 12분' 칩(보낼 안내와 나란히). 다 보냈거나 [이번엔 안 보내기] 면 사라진다.
 * 말로 연 것('/?greet=1')은 때가 아니어도 다음에 올 인사로 열린다. 대표가 팀장 화면을 볼 때는 그리지 않는다.
 */
import { Suspense, lazy, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { PartyPopper } from 'lucide-react'
import type { ClientOpsRecord } from '../../types/clientOps'
import { useViewingPilot } from '../../auth/osAccess'
import { greetRows, greetSeasonNext, greetSeasonNow, type GreetSeason } from '../../services/greeting'
import type { GreetKind } from '../../services/greetMark'
import type { ContactTouch } from '../../services/recontact'
import { useToast } from '../ui/toastContext'
import { isPicked, readGreetPrefs, writeGreetPrefs, type GreetPrefs } from './greetPrefs'

const GreetSheet = lazy(() => import('./GreetSheet').then((m) => ({ default: m.GreetSheet })))

export function TodayGreet({
  clients,
  today,
  workspaceId,
  touch,
  onSaved,
  chip = false,
  open: signal,
}: {
  clients: readonly ClientOpsRecord[]
  today: string
  workspaceId: string | null
  /** 업무 일기에서 읽은 마지막 연락 — 이야기 나눈 분인지 가른다 */
  touch: ReadonlyMap<string, ContactTouch> | null
  onSaved: (record: ClientOpsRecord) => void
  chip?: boolean
  /** 밖에서 연다(?greet=) — n 이 바뀔 때마다 한 번 */
  open?: { n: number; kind: GreetKind | 'holiday' | null }
}) {
  const viewing = useViewingPilot() !== null
  const { showToast } = useToast()
  const now = useMemo(() => greetSeasonNow(today), [today])
  const [shown, setShown] = useState<GreetSeason | null>(null)
  const season = shown ?? now
  const [store, setStore] = useState<{ key: string; prefs: GreetPrefs } | null>(null)
  const key = season ? `${workspaceId ?? ''}|${season.id}` : ''
  const prefs = useMemo(() => (store && store.key === key ? store.prefs : readGreetPrefs(workspaceId, season?.id ?? '')), [store, key, workspaceId, season])
  const keep = (next: GreetPrefs) => {
    if (!season) return
    writeGreetPrefs(workspaceId, season.id, next)
    setStore({ key, prefs: next })
  }
  const n = signal?.n ?? 0
  const kind = signal?.kind ?? null
  useEffect(() => {
    if (n > 0) setShown(greetSeasonNext(today, kind))
    // 열라는 신호가 바뀔 때만 — 날짜가 넘어가도 저절로 다시 열지 않는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n])
  const left = useMemo(() => (now && !viewing ? greetRows(clients, now, today, '', touch).filter((r) => !r.sentOn && isPicked(prefs, r)).length : 0), [clients, now, today, touch, prefs, viewing])
  if (viewing) return null
  const count = shown && now && shown.id !== now.id ? 0 : prefs.skip ? 0 : left
  const label = `${now?.word ?? ''} ${count}분`
  return (
    <>
      {now && count > 0 && (
        <button
          type="button"
          onClick={() => setShown(now)}
          aria-label={`${label} — 한 분씩 넘기며 보내요`}
          data-testid="today-greet"
          data-count={count}
          data-guide="fn-greet"
          className={
            chip
              ? 'tap inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-left hover:border-slate-300 hover:bg-slate-50'
              : 'tap t-sub inline-flex shrink-0 items-center gap-1.5 font-semibold text-brand-700 hover:underline'
          }
        >
          <PartyPopper aria-hidden="true" className={`size-4 shrink-0 ${chip ? 'text-slate-500' : ''}`} />
          {chip ? (
            <>
              <span className="t-sub break-keep whitespace-nowrap text-slate-600">{now.word}</span>
              <strong className="t-body font-bold whitespace-nowrap text-brand-700 tabular-nums">{count}분</strong>
            </>
          ) : (
            label
          )}
        </button>
      )}
      {shown &&
        createPortal(
          <Suspense fallback={null}>
            <GreetSheet
              key={shown.id}
              season={shown}
              clients={clients}
              today={today}
              workspaceId={workspaceId}
              touch={touch}
              prefs={prefs}
              onPrefs={keep}
              onSaved={onSaved}
              onSkip={
                now?.id === shown.id
                  ? () => {
                      keep({ ...prefs, skip: true })
                      setShown(null)
                      showToast(`이번 ${shown.word}는 넘겼어요`, { label: '되돌리기', onClick: () => keep({ ...prefs, skip: false }) })
                    }
                  : undefined
              }
              onClose={() => setShown(null)}
            />
          </Suspense>,
          document.body,
        )}
    </>
  )
}
