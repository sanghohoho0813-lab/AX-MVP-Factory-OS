/**
 * D-1092 미리 준비할 사업 — 지원사업 화면의 한 줄 단추 · 목록 창, 업체 화면의 칸.
 * 판정은 services/grants/season 한 곳(공고 목록과 같은 자격 맞추기) · 문구 · 신청 준비 · 반응 확인은 공고와 같은 길을 쓴다.
 */
import { useMemo, useState } from 'react'
import { ArrowRight, CalendarClock, ChevronDown, ClipboardCheck, Copy } from 'lucide-react'
import { deadlineOf, type GrantMatch, type GrantNotice } from '../../services/grants/grantMatch'
import { SEASON_WORD, seasonBeside } from '../../services/grants/season'
import { applicationFor, applyReadiness } from '../../services/grants/grantApply'
import type { ClientMatch, GrantClient } from '../../services/grants/grantView'
import { BottomSheet } from '../ui/primitives'
import { Button } from '../ui/Button'
import { DeadlineText, ReasonList, VerdictBadge } from './GrantParts'

const mdOf = (iso: string) => (iso ? `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}` : '')

/** 공고 창 안 — 미리 준비할 것 · 안 되는 경우 · 어느 공고에서 본 것인지 */
export function SeasonNotes({ notice, today }: { notice: GrantNotice; today: string }) {
  const d = deadlineOf(notice, today)
  return (
    <div className="flex flex-col gap-2" data-testid="season-notes">
      {notice.prepare?.length ? (
        <p className="t-sub break-keep text-slate-700">
          <span className="font-semibold text-slate-900">미리 준비할 것</span> · {notice.prepare.join(' · ')}
        </p>
      ) : null}
      {notice.blocks?.length ? (
        <p className="t-sub break-keep text-slate-700">
          <span className="font-semibold text-slate-900">안 되는 경우</span> · {notice.blocks.join(' · ')}
        </p>
      ) : null}
      <p className="t-meta break-keep text-slate-500">
        {notice.sourceDoc ? `${notice.sourceDoc}에서 확인했어요. ` : ''}
        {d.state === 'upcoming' && !notice.applyStart ? '정확한 날짜는 공고가 나오면 저절로 바뀌어요.' : '신청 전에 공고 글을 한 번 더 확인해 주세요.'}
      </p>
    </div>
  )
}

/** 지원사업 화면의 한 줄 — 누르면 목록 창 */
export function SeasonLine({ count, clients, onOpen }: { count: number; clients: number; onOpen: () => void }) {
  if (!count) return null
  return (
    <button
      type="button"
      onClick={onOpen}
      data-testid="season-open"
      data-guide="fn-grant-season"
      className="tap t-body flex w-full items-center gap-2 rounded-(--radius-panel) border border-slate-200 bg-white px-4 py-3 text-left font-semibold text-slate-900 hover:bg-slate-50"
    >
      <CalendarClock aria-hidden="true" className="size-5 shrink-0 text-slate-500" />
      <span className="min-w-0 flex-1 break-keep">미리 준비할 사업{clients > 0 ? ` · ${clients}곳` : ` ${count}개`}</span>
      <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
    </button>
  )
}

const FIRST = 5

/** 목록 창 — 열리는 차례 · 사업마다 맞는 업체 수 */
export function SeasonSheet({ notices, reach, today, onPick, onClose }: { notices: readonly GrantNotice[]; reach: ReadonlyMap<string, ClientMatch[]>; today: string; onPick: (id: string) => void; onClose: () => void }) {
  const [all, setAll] = useState(false)
  const rows = useMemo(() => {
    const withReach = notices.map((n) => ({ n, c: reach.get(n.id) ?? [] }))
    // 맞는 업체가 있는 사업 먼저 — 없는 사업은 아래에(차례는 그대로 열리는 때)
    return [...withReach.filter((x) => x.c.length), ...withReach.filter((x) => !x.c.length)]
  }, [notices, reach])
  const shown = all ? rows : rows.slice(0, FIRST)
  return (
    <BottomSheet title="미리 준비할 사업" onClose={onClose}>
      <div className="flex flex-col gap-3" data-testid="season-sheet">
        <p className="t-sub break-keep text-slate-500">{SEASON_WORD}에 열리는 정부 사업이에요. 누르면 맞는 업체가 보여요.</p>
        <ul className="flex flex-col divide-y divide-slate-100 overflow-hidden rounded-(--radius-panel) border border-slate-200 bg-white">
          {shown.map(({ n, c }) => {
            const fit = c.filter((x) => x.match.verdict === 'fit').length
            return (
              <li key={n.id}>
                <button type="button" onClick={() => onPick(n.id)} data-testid="season-row" data-id={n.id} className="tap flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-slate-50">
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="t-body break-keep font-semibold text-slate-900">{n.title}</span>
                    <span className="t-sub text-slate-500" data-testid="season-reach">
                      {c.length === 0 ? '맞는 업체 없음' : [fit ? `조건 맞음 ${fit}곳` : '', c.length - fit ? `확인하면 되는 곳 ${c.length - fit}곳` : ''].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <DeadlineText d={deadlineOf(n, today)} />
                </button>
              </li>
            )
          })}
        </ul>
        {!all && rows.length > FIRST && (
          <Button variant="secondary" onClick={() => setAll(true)} className="self-center" data-testid="season-more">
            {rows.length - FIRST}개 더 보기
          </Button>
        )}
      </div>
    </BottomSheet>
  )
}

/** 업체 화면 · 지원사업 업체 창 — 곧 열리는 사업 세 줄 · 누르면 까닭과 준비할 것 */
export function SeasonForClient({
  client,
  notices,
  today,
  onCopy,
  onPrepare,
  onOpenApply,
  sentOf,
  skip,
}: {
  client: GrantClient
  /** 바로 위 '맞는 지원사업' 에 이미 있는 공고 — 같은 사업을 두 번 보이지 않게 */
  skip?: readonly GrantMatch[]
  /** 받아 온 공고(진짜 공고가 나온 사업은 그 날짜로) */
  notices: readonly GrantNotice[]
  today: string
  onCopy: (m: GrantMatch) => void
  /** 이 업체로 신청 준비 — 저장은 부르는 화면이(없으면 단추를 숨긴다) */
  onPrepare?: (notice: GrantNotice) => Promise<unknown>
  onOpenApply?: () => void
  sentOf: (noticeId: string) => string
}) {
  const rows = useMemo(() => seasonBeside(client.record, notices, skip ?? [], today), [client.record, notices, today, skip])
  const [all, setAll] = useState(false)
  const [open, setOpen] = useState('')
  const [busy, setBusy] = useState('')
  if (!rows.length) return null
  const prepare = async (m: GrantMatch) => {
    if (!onPrepare || busy) return
    setBusy(m.notice.id)
    try {
      await onPrepare(m.notice)
    } finally {
      setBusy('')
    }
  }
  return (
    <section className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-4" aria-label="미리 준비할 사업" data-testid="season-client">
      <h4 className="t-card text-slate-900">미리 준비할 사업 {rows.length}개</h4>
      <ul className="flex flex-col divide-y divide-slate-100 rounded-(--radius-control) border border-slate-200 bg-white">
        {(all ? rows : rows.slice(0, 3)).map(({ match: m, again }) => {
          const n = m.notice
          const on = open === n.id
          const app = applicationFor(client.record, n)
          const ready = app?.docs ? applyReadiness(client.record, app, today) : null
          const sent = sentOf(n.id)
          return (
            <li key={n.id} className="flex flex-col gap-2 px-3 py-3" data-testid="season-item" data-id={n.id}>
              <button type="button" onClick={() => setOpen(on ? '' : n.id)} aria-expanded={on} className="tap -mx-2 flex items-start gap-2 rounded-(--radius-control) px-2 py-1 text-left" data-testid="season-item-open">
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="t-body break-keep font-semibold text-slate-900">{n.title}</span>
                  <span className="t-sub flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-500">
                    <DeadlineText d={m.deadline} />
                    <VerdictBadge v={m.verdict} />
                    {again && <span className="font-semibold text-brand-700" data-testid="season-again">작년에 도전했던 사업</span>}
                    {sent && <span>· 알림 보냄 {mdOf(sent)}</span>}
                  </span>
                </span>
                <ChevronDown aria-hidden="true" className={`mt-1 size-4 shrink-0 text-slate-400 transition-transform ${on ? 'rotate-180' : ''}`} />
              </button>
              {on && (
                <div className="flex flex-col gap-2" data-testid="season-item-body">
                  {n.amountText && (
                    <p className="t-sub break-keep text-slate-700">
                      <span className="font-semibold text-slate-900">지원</span> · {n.amountText}
                    </p>
                  )}
                  <ReasonList reasons={m.reasons} />
                  <SeasonNotes notice={n} today={today} />
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={() => onCopy(m)} data-testid="season-copy">
                  <Copy aria-hidden="true" className="size-4" /> 안내 문구 복사
                </Button>
                {ready ? (
                  <button type="button" onClick={onOpenApply} className="tap t-sub inline-flex min-h-10 items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3 font-semibold text-brand-800 hover:bg-brand-100" data-testid="season-applied">
                    <ClipboardCheck aria-hidden="true" className="size-4 shrink-0" /> 준비 중 · 서류 {ready.ready}/{ready.total}
                  </button>
                ) : (
                  onPrepare && (
                    <Button size="sm" variant="secondary" disabled={busy !== ''} onClick={() => void prepare(m)} data-testid="season-prepare">
                      <ClipboardCheck aria-hidden="true" className="size-4" /> 신청 준비
                    </Button>
                  )
                )}
              </div>
            </li>
          )
        })}
      </ul>
      {!all && rows.length > 3 && (
        <button type="button" onClick={() => setAll(true)} className="tap t-sub inline-flex min-h-10 items-center self-start font-semibold text-brand-700 hover:underline" data-testid="season-client-more">
          {rows.length - 3}개 더 보기
        </button>
      )}
    </section>
  )
}
