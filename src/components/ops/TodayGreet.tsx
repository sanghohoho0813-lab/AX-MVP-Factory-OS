/**
 * D-1044 오늘 — 새해 · 설 · 추석 앞에만 보이는 '새해 인사 12분' 칩(보낼 안내와 나란히). 다 보냈거나 [이번엔 안 보내기] 면 사라진다.
 * D-1082 그다음은 '지난해 서류 부탁 n분'(1월 · 4월 · 7월).
 * D-1079 1월에는 인사를 마친 뒤 같은 자리에 '올해 달라진 것 안내 n분' — 한 번에 칩 하나만.
 * D-1101 세금 신고 45일 전부터는 '세금 신고 전 확인 n분'(법인 2 ~ 3월 · 개인 4 ~ 5월 · 결산월이 다르면 그때).
 * 말로 연 것('/?greet=1')은 때가 아니어도 다음에 올 인사로 열린다. 대표가 팀장 화면을 볼 때는 그리지 않는다.
 */
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { FileText, PartyPopper, ReceiptText } from 'lucide-react'
import type { ClientOpsRecord } from '../../types/clientOps'
import { useViewingPilot } from '../../auth/osAccess'
import type { GreetSeason } from '../../services/greeting'
import type { GreetKind } from '../../services/greetMark'
import type { ContactTouch } from '../../services/recontact'
import { useToast } from '../ui/toastContext'
import { isPicked, readGreetPrefs, writeGreetPrefs, type GreetPrefs } from './greetPrefs'

/** 누구에게 무엇을 알릴지는 정책자금 판정까지 본다 — 첫 화면과 함께 받지 않고 그린 뒤에(한 번 받으면 그대로) */
type GreetLib = typeof import('../../services/greeting')
let kept: GreetLib | null = null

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
  open?: { n: number; kind: GreetKind | 'holiday' | null; only?: string }
}) {
  const viewing = useViewingPilot() !== null
  const { showToast } = useToast()
  const [shown, setShown] = useState<GreetSeason | null>(null)
  const [lib, setLib] = useState<GreetLib | null>(kept)
  useEffect(() => {
    if (viewing || lib) return
    let alive = true
    void import('../../services/greeting').then(
      (m) => {
        kept = m
        if (alive) setLib(m)
      },
      () => undefined,
    )
    return () => {
      alive = false
    }
  }, [viewing, lib])
  const [store, setStore] = useState<{ key: string; prefs: GreetPrefs } | null>(null)
  // 지금 띄울 것 — 인사가 먼저, 다 보냈거나 넘겼으면 그다음. 창이 열려 있는 동안에도 같은 셈(다 보내면 칩이 다음 것으로)
  const { now, count } = useMemo(() => {
    const none = { now: null as GreetSeason | null, count: 0 }
    if (viewing || !lib) return none
    for (const s of lib.seasonsNow(today)) {
      const p = store?.key === `${workspaceId ?? ''}|${s.id}` ? store.prefs : readGreetPrefs(workspaceId, s.id)
      if (p.skip) continue
      const left = lib.greetRows(clients, s, today, '', touch, '', p.tell).filter((r) => !r.sentOn && isPicked(p, r) && !p.skipped?.includes(r.id)).length
      if (left > 0) return { now: s, count: left }
    }
    return none
  }, [clients, today, touch, viewing, store, workspaceId, lib])
  const season = shown ?? now
  const key = season ? `${workspaceId ?? ''}|${season.id}` : ''
  const prefs = useMemo(() => (store && store.key === key ? store.prefs : readGreetPrefs(workspaceId, season?.id ?? '')), [store, key, workspaceId, season])
  const keep = (next: GreetPrefs) => {
    if (!season) return
    writeGreetPrefs(workspaceId, season.id, next)
    setStore({ key, prefs: next })
  }
  const n = signal?.n ?? 0
  const kind = signal?.kind ?? null
  const only = signal?.only ?? ''
  const asked = useRef(0)
  useEffect(() => {
    if (!lib || n <= asked.current) return
    asked.current = n
    setShown(lib.greetSeasonNext(today, kind, only))
    // 열라는 신호가 바뀔 때만 — 날짜가 넘어가도 저절로 다시 열지 않는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, lib])
  if (viewing) return null
  const Icon = now?.kind === 'docs' ? FileText : now?.kind === 'tax' ? ReceiptText : PartyPopper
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
          data-guide={now.kind === 'law' ? 'fn-year-news' : now.kind === 'docs' ? 'fn-year-docs' : now.kind === 'tax' ? 'fn-filing-check' : 'fn-greet'}
          className={
            chip
              ? 'tap inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-left hover:border-slate-300 hover:bg-slate-50'
              : 'tap t-sub inline-flex shrink-0 items-center gap-1.5 font-semibold text-brand-700 hover:underline'
          }
        >
          <Icon aria-hidden="true" className={`size-4 shrink-0 ${chip ? 'text-slate-500' : ''}`} />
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
                !shown.wide && lib?.seasonsNow(today).some((s) => s.id === shown.id)
                  ? () => {
                      // 세금 신고는 회사마다 때가 다르다 — 지금 보이는 곳만 넘기고, 나중에 신고가 가까워지는 곳은 그때 다시
                      const skipped = shown.kind === 'tax' ? lib.greetRows(clients, shown, today, '', touch).map((r) => r.id) : []
                      keep(shown.kind === 'tax' ? { ...prefs, skipped: [...new Set([...(prefs.skipped ?? []), ...skipped])] } : { ...prefs, skip: true })
                      setShown(null)
                      showToast(shown.kind === 'law' ? '올해는 보내지 않기로 했어요' : shown.kind === 'docs' ? '이번에는 부탁하지 않기로 했어요' : shown.kind === 'tax' ? '이번 신고에는 보내지 않기로 했어요' : `이번 ${shown.word}는 넘겼어요`, { label: '되돌리기', onClick: () => keep({ ...prefs, skip: false, skipped: prefs.skipped ?? [] }) })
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
