/**
 * 오늘 — 안부 챙길 계약 고객 (D-155).
 * 한 달 넘게 조용한 계약 고객 · 계약 1주년이 다가오는 고객. 줄마다 [안부 카톡] [연락했어요] [다음에] , 1주년은 [성과 보고서].
 * D-684 계약 끝나는 날이 30일 안(끝난 뒤 30일까지) — [재계약 문구] [성과 보고서] [재계약했어요](새 끝나는 날 고르기) [연락했어요](7일 뒤 다시) [다음에].
 * D-1021 매달 받는 고객이 있으면 25일부터 다음 달 10일까지 맨 위에 '12월 한 일 알리기 · n곳' 한 줄 → 글 만들기 창.
 * D-1054 맡은 일이 진행 중인데 2주 넘게 소식을 전하지 않은 고객이 있으면 '진행 상황 알릴 때 · n곳' 한 줄 → 같은 글 만들기 창.
 * D-1023 맡은 일을 잘 마친 지 2주 안인 고객이 있으면 '소개 부탁하기 좋은 곳 · n곳' 한 줄 → 부탁 글 창.
 * 챙길 곳이 없으면 칸을 그리지 않는다 — 오늘 화면을 길게 만들지 않으려고.
 */
import { useMemo, useState } from 'react'
import { ChevronRight, HeartHandshake } from 'lucide-react'
import type { ClientOpsRecord } from '../../types/clientOps'
import { careList } from '../../services/clientCare'
import type { ContactTouch } from '../../services/recontact'
import { Fold } from '../ui/fold'
import { CareRow } from './CareRow'
import { useSubsidyBooks } from './useSubsidyBook'
import { useMonthNews, useMonthNewsDue, useProgressDue } from './useMonthNews'
import { useRefer, useReferDue } from './useRefer'
import { monthWord } from '../../services/monthNews'

const SHOW = 4

export function TodayCare({
  clients,
  today,
  workspaceId,
  onSaved,
  touch,
}: {
  /** D-1048 업무 일기에서 읽은 마지막 이야기 — 오늘 통화한 고객을 조용하다고 하지 않게 */
  touch?: ReadonlyMap<string, ContactTouch> | null
  clients: ClientOpsRecord[]
  today: string
  /** D-212: 누르기 직전에 이 작업실 기록을 새로 읽는다 */
  workspaceId: string | null
  onSaved: (record: ClientOpsRecord) => void
}) {
  const items = useMemo(() => careList(clients, today, touch), [clients, today, touch])
  const [all, setAll] = useState(false)
  // D-1008 문구의 '자금 확보 …' 가 성과 보고서 숫자와 같게 — 받은 고용지원금도(챙길 곳이 있을 때만 읽는다)
  const subsidy = useSubsidyBooks(workspaceId, items.map((i) => i.clientId))
  const news = useMonthNews({ workspaceId, onSaved })
  const newsDue = useMonthNewsDue(clients, today, workspaceId)
  const progress = useProgressDue(clients, today, workspaceId, touch)
  // D-1023 맡은 일을 잘 마친 지 2주 안인 고객 — 소개를 부탁하기 좋은 때
  const refer = useRefer({ workspaceId, clients, onSaved })
  const referDue = useReferDue(clients, today)
  const sheets = (
    <>
      {news.sheet(newsDue, progress)}
      {refer.sheet(referDue)}
    </>
  )
  if (items.length === 0 && newsDue.clients.length === 0 && progress.clients.length === 0 && referDue.length === 0) return sheets
  const byId = new Map(clients.map((c) => [c.id, c]))

  const shown = all ? items : items.slice(0, SHOW)
  return (
    <>
    {/* D-192: 접어 두고 숫자만 — 설명은 목차에 마우스를 올리거나 ⓘ */}
    <Fold
      id="today.care"
      title="안부 챙길 계약 고객"
      headingId="today-care-title"
      testId="today-care"
      icon={
        <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-nav-ops">
          <HeartHandshake className="size-4" />
        </span>
      }
      count={items.length + newsDue.clients.length + progress.clients.length + referDue.length}
    >
      {newsDue.clients.length > 0 && (
        <button
          type="button"
          onClick={() => news.openDue(newsDue)}
          className="tap flex min-h-12 w-full items-center gap-3 rounded-(--radius-panel) border border-slate-200 bg-white px-4 text-left hover:bg-slate-50"
          data-testid="care-news"
          data-guide="fn-month-news"
          data-count={newsDue.clients.length}
        >
          <span className="t-sub min-w-0 flex-1 font-bold break-keep text-slate-900">
            {monthWord(newsDue.ym)} 한 일 알리기 · {newsDue.clients.length}곳
          </span>
          <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
        </button>
      )}
      {progress.clients.length > 0 && (
        <button
          type="button"
          onClick={() => news.openDue(progress)}
          className="tap flex min-h-12 w-full items-center gap-3 rounded-(--radius-panel) border border-slate-200 bg-white px-4 text-left hover:bg-slate-50"
          data-testid="care-progress"
          data-guide="fn-progress-news"
          data-count={progress.clients.length}
        >
          <span className="t-sub min-w-0 flex-1 font-bold break-keep text-slate-900">진행 상황 알릴 때 · {progress.clients.length}곳</span>
          <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
        </button>
      )}
      {referDue.length > 0 && (
        <button
          type="button"
          onClick={() => refer.openDue(referDue)}
          className="tap flex min-h-12 w-full items-center gap-3 rounded-(--radius-panel) border border-slate-200 bg-white px-4 text-left hover:bg-slate-50"
          data-testid="care-refer"
          data-guide="fn-refer"
          data-count={referDue.length}
        >
          <span className="t-sub min-w-0 flex-1 font-bold break-keep text-slate-900">소개 부탁하기 좋은 곳 · {referDue.length}곳</span>
          <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
        </button>
      )}
      {items.length > 0 && <ul className="flex flex-col divide-y divide-slate-100 rounded-(--radius-panel) border border-slate-200 bg-white">
        {shown.map((it) => {
          const rec = byId.get(it.clientId)
          return rec ? <CareRow key={it.clientId} item={it} record={rec} today={today} workspaceId={workspaceId} subsidy={subsidy} onSaved={onSaved} /> : null
        })}
      </ul>}
      {items.length > SHOW && (
        <button type="button" className="tap t-sub self-start font-semibold text-brand-700 hover:underline" data-testid="care-more" onClick={() => setAll((v) => !v)}>
          {all ? '접기' : `${items.length - SHOW}곳 더 보기`}
        </button>
      )}
    </Fold>
    {sheets}
    </>
  )
}
