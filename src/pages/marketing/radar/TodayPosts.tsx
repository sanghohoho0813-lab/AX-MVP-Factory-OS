/**
 * D-360 오늘 화면 맨 위 한 줄 — 이번 주 1주일치 프로젝트에서 '오늘 올릴 것'.
 * 대표는 아침에 오늘 화면을 먼저 연다 — 마케팅 화면을 따로 열지 않아도 오늘 올릴 글(스레드 · 쇼츠 · 롱폼)이 한 줄로,
 * 누르면 그 탭으로(?week=1&start=&wt=). 이번 주(오늘이 든 주) 프로젝트가 없으면 그리지 않는다.
 * 마케팅은 대표 전용 — 팀장(Pilot)은 마케팅이 열린 계정만.
 */
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, Megaphone } from 'lucide-react'
import { todayLocalDate } from '../../../lib/appClock'
import { useIsPilot } from '../../../auth/osAccess'
import { usePilotMarketingScreens } from '../../../config/pilotMarketing'
import { dayLabel } from '../../../services/marketing/weekPlan'
import { postingDay, postsOfDay } from '../../../services/marketing/todayPosts'
import { listIdeas } from '../../../services/marketing/radarStore'
import { listShortPosts } from '../../../services/marketing/shorts'
import { listThreadPosts } from '../../../services/marketing/threads'
import { weekItemId } from '../../../services/marketing/weekCollect'
import { allWeeks, subscribeWeek, weekSaved, weekVersion } from '../../../services/marketing/weekRun'

/** workspaceId 를 주면 이미 [올렸어요] 한 글은 뺀다(D-1074 — 올린 뒤에도 하루 종일 '오늘 올릴 것' 이 떠 있었다) */
export default function TodayPosts({ workspaceId }: { workspaceId?: string | null }) {
  const pilot = useIsPilot()
  const open = usePilotMarketingScreens()
  const version = useSyncExternalStore(subscribeWeek, weekVersion)
  const today = todayLocalDate()
  const { monday, day } = postingDay(today)
  const has = useMemo(() => !!(weekSaved(monday) ?? allWeeks().find((w) => w.start === monday)), [monday, version]) // eslint-disable-line react-hooks/exhaustive-deps
  const shown = has && !(pilot && !open)
  const [done, setDone] = useState<ReadonlySet<string> | null>(null)
  useEffect(() => {
    if (!shown || workspaceId === undefined) return
    let alive = true
    void Promise.allSettled([listThreadPosts(workspaceId), listShortPosts(workspaceId), listIdeas(workspaceId)]).then(([t, s, i]) => {
      if (!alive) return
      const posted = [...(t.status === 'fulfilled' ? t.value : []), ...(s.status === 'fulfilled' ? s.value : [])].filter((p) => p.status === 'posted').map((p) => p.id)
      setDone(new Set([...posted, ...(i.status === 'fulfilled' ? i.value : []).filter((x) => x.status === 'published').map((x) => x.id)]))
    })
    return () => {
      alive = false
    }
  }, [shown, workspaceId, version])
  // 이미 올렸는지 읽는 동안은 그리지 않는다(떴다가 사라지지 않게)
  if (!shown || (workspaceId !== undefined && !done)) return null
  const items = postsOfDay(day).filter((x) => !done?.has(weekItemId(workspaceId ?? null, monday, x.slot)))
  if (!items.length) return null
  return (
    <Link
      to={`/marketing?week=1&start=${monday}&wt=${items[0].tab}`}
      className="tap t-sub inline-flex max-w-full min-w-0 items-center gap-1.5 self-start rounded-full border border-slate-200 bg-white px-3 py-1 font-semibold text-violet-900 hover:bg-violet-100"
      data-testid="today-posts"
    >
      <Megaphone aria-hidden="true" className="size-4 shrink-0 text-violet-700" />
      <span className="min-w-0 truncate">
        오늘 올릴 것 · {dayLabel(monday, day)} {items.map((x) => x.text).join(' · ')}
      </span>
      <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
    </Link>
  )
}
