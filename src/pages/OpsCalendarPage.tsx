import { ArrangeArea, ArrangeItem } from '../components/ui/arrange'
import { usePageLayout, visibilityOf } from '../lib/pageLayout'
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type LiHTMLAttributes } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarCheck2, CalendarPlus, ChevronDown, ChevronLeft, ChevronRight, Plus, TriangleAlert } from 'lucide-react'
import { WorkspaceScope } from '../components/workspace/WorkspaceScope'
import { useToast } from '../components/ui/toastContext'
import { listClients } from '../services/clientOpsService'
import { todoRequestProgress } from '../services/docRequests'
import {
  createJournalEntry,
  deleteJournalEntry,
  listJournal,
  postponedDue,
  shiftDate,
  todosOn,
  updateJournalEntry,
} from '../services/journalService'
import {
  SCHEDULE_KIND_CLASS,
  SCHEDULE_KIND_LABEL,
  buildAllSchedule,
  groupByDate,
  monthGrid,
  shiftMonth,
  weekGrid,
  weekLabel,
  type ScheduleEvent,
  type ScheduleKind,
} from '../services/clientOpsSchedule'
import { dueText } from '../services/clientOpsAlerts'
import { nowIso, todayLocalDate, nowDate } from '../lib/appClock'
import type { ClientOpsRecord } from '../types/clientOps'
import type { JournalEntry } from '../types/bridge'
import { TodoActionSheet, TodoComposer, TodoRow, type TodoAction, type TodoEdits } from '../components/journal/TodoBoard'
import { Button } from '../components/ui/Button'
import { PageHeader } from '../components/ui/PageHeader'
import { ScheduleTabs } from '../components/journal/ScheduleTabs'
import { CalendarQuickSheet, HolidayImportSheet, type QuickTodoInput } from '../components/journal/CalendarQuickSheet'
import { addDays, addDaysOff, dateLabel, daysOffByDate, listDaysOff, missingPublicHolidays, holidayYearToAdd, monthWorkdays, prevWorkday, removeDayOff, type DayOff, type DayOffKind } from '../services/daysOff'
import { readRaw, writeRaw } from '../storage/localStore'
import { HintTip } from '../components/ui/fold'
import { hintFor } from '../content/sectionHints'
import { dailyPatch, dailyTodos, draftFields, isCompanyEntry, isPersonalEntry, touchesDaily } from '../services/journalKind'
import { MARK_BG, markOf, useTodoMarks } from '../services/todoMarks'
import { ghostsByDate, recordMove, shortDay, todoDay, useTodoTrail } from '../services/todoTrail'
import { PrivateNote } from '../components/journal/PrivateNote'
import { usePitchReplySheet } from '../components/ops/usePitchReplySheet'
import { useApptResult } from '../components/ops/useApptResult'
import { useGoOut } from '../components/ops/useGoOut'
import { goKindOf } from '../services/goOut'
import { apptDue, minutesNow } from '../services/apptDue'
import { useIsPhone } from '../lib/useIsPhone'
import { LoadFailed } from '../components/ui/LoadFailed'
import { useMissedRead } from '../lib/useMissedRead'

// D-646 머리 [AI 도우미] 단추는 달력을 그린 뒤에 받는다
const AiAssist = lazy(() => import('../components/ai/AiAssist').then((m) => ({ default: m.AiAssist })))

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
const KINDS: ScheduleKind[] = ['next', 'task', 'funding', 'payment', 'document', 'tool']

/**
 * D-757(대표 2026-12-07 "일정 달력도 주간으로도 · 월간으로도 · 연간으로도 — 버튼 하나에 딱딱 누르면 왔다 갔다").
 * 달 이름 줄의 [주간 · 월간 · 연간] 하나로 오간다. 고른 보기는 이 기기에 기억(처음은 월간 — 예전 그대로).
 */
type CalView = 'week' | 'month' | 'year'
const CAL_VIEWS: CalView[] = ['week', 'month', 'year']
const CAL_VIEW_LABEL: Record<CalView, string> = { week: '주간', month: '월간', year: '연간' }
const CAL_VIEW_KEY = 'axmvp.calendar.view'
const PREV_LABEL: Record<CalView, [string, string]> = { week: ['지난주', '이전 주'], month: ['지난달', '이전 달'], year: ['작년', '이전 해'] }
const NEXT_LABEL: Record<CalView, [string, string]> = { week: ['다음 주', '다음 주'], month: ['다음 달', '다음 달'], year: ['내년', '다음 해'] }
function readCalView(): CalView {
  try {
    const v = readRaw(CAL_VIEW_KEY)
    return v === 'week' || v === 'year' ? v : 'month'
  } catch {
    return 'month'
  }
}

function CalendarContent({ workspaceId, userId }: { workspaceId: string | null; userId: string | null }) {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const today = todayLocalDate()
  const [records, setRecords] = useState<ClientOpsRecord[]>([])
  /** 달력에는 마감만이 아니라 내가 적은 할 일도 함께 뜬다 */
  const [journal, setJournal] = useState<JournalEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  /** D-1069 처음 읽기에 실패했으면 '남은 일정 0건' 인 빈 달력 대신 [다시 불러오기] */
  const { missed, done: readDone, fail: readFail } = useMissedRead(workspaceId)
  const [ym, setYm] = useState<[number, number]>(() => {
    const [y, m] = today.split('-')
    return [Number(y), Number(m)]
  })
  const [hidden, setHidden] = useState<Set<ScheduleKind>>(new Set())
  // D-692(토스처럼 ⑤) 종류 거르기는 달력 아래 [종류 n/m ▾] 를 누를 때 — 거른 것이 있으면 펼친 채
  const [kindsOpen, setKindsOpen] = useState(false)
  const phone = useIsPhone()
  const [picked, setPicked] = useState<string | null>(today)
  /** 눌러서 연 할 일 */
  const [todoPick, setTodoPick] = useState<JournalEntry | null>(null)
  /** D-139: 쉬는 날(공휴일 · 대체공휴일 · 명절 · 휴무) — 못 읽어도 달력은 뜬다 */
  const [daysOff, setDaysOff] = useState<DayOff[]>([])
  /** D-139: 달력에서 바로 적기 창 */
  const [quick, setQuick] = useState<{ date: string; tab: 'todo' | 'off' } | null>(null)
  const [holidayImport, setHolidayImport] = useState(false)

  /** D-512 '받았는지 확인' 할 일 → 그 요청의 진행(서류 7/10 받음) */
  const docReqByTodo = useMemo(() => todoRequestProgress(records, today), [records, today])

  const load = useCallback(async () => {
    try {
      setLoading(true)
      const [c, j] = await Promise.all([listClients(workspaceId), listJournal(workspaceId)])
      setRecords(c)
      setJournal(j)
      setLoadError('')
      readDone()
      setDaysOff(await listDaysOff(workspaceId).catch(() => [] as DayOff[]))
    } catch (cause) {
      // D-120: 못 읽으면 빈 달력 대신 알린다
      if (readFail()) return
      setLoadError(cause instanceof Error ? cause.message : '일정을 불러오지 못했습니다.')
    } finally {
      setLoading(false)
    }
  }, [workspaceId, readDone, readFail])

  useEffect(() => {
    void load()
  }, [load])

  const events = useMemo(
    () => buildAllSchedule(records, today).filter((e) => !hidden.has(e.kind)),
    [records, today, hidden],
  )
  const byDate = useMemo(() => groupByDate(events), [events])
  const days = useMemo(() => monthGrid(ym[0], ym[1]), [ym])
  const monthPrefix = `${ym[0]}-${String(ym[1]).padStart(2, '0')}`
  const pickedEvents = picked ? (byDate.get(picked) ?? []) : []
  // D-158: 그날 할 일은 적은 순서대로 1 · 2 · 3 번호를 붙인다(대표) — 끝낸 것도 자리 그대로(줄만 그어짐)
  const pickedTodos = useMemo(
    () => (picked ? todosOn(journal, picked).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)) : []),
    [journal, picked],
  )
  /** D-752 매일 고정 할 일 — 오늘을 골랐을 때 그날 목록 맨 위 */
  const pickedDaily = useMemo(() => dailyTodos(journal, today), [journal, today])
  /** 날짜별 내가 적은 할 일 — 안 끝낸 것 먼저(todosOn 과 같은 순서). 휴대폰은 점, PC 는 칸 안에 글로 (D-156) */
  const todosByDate = useMemo(() => {
    const map = new Map<string, JournalEntry[]>()
    for (const e of journal) {
      if (e.entryType !== 'follow_up' || e.dueDate === '') continue
      const list = map.get(e.dueDate)
      if (list) list.push(e)
      else map.set(e.dueDate, [e])
    }
    for (const [d, list] of map) map.set(d, todosOn(list, d))
    return map
  }, [journal])
  // D-486 미룬 할 일 흔적 — 처음 하려던 날에 옅은 주황으로 남긴다(할 일 수에는 안 셈)
  const trail = useTodoTrail()
  // D-755 중요 표시 — 휴대폰 점 · PC 칸 줄 앞 점도 그 색
  const marks = useTodoMarks()
  const ghosts = useMemo(() => ghostsByDate(trail, journal), [trail, journal])
  const pickedGhosts = picked ? (ghosts.get(picked) ?? []) : []
  const nameById = useMemo(() => new Map(records.map((r) => [r.id, r.companyName])), [records])
  const shortName = (n: string) => n.replace(/\(주\)|㈜|주식회사/g, '').trim()
  const clientNameOfId = (id: string | null | undefined) => (id ? (nameById.get(id) ?? '') : '')

  const offMap = useMemo(() => daysOffByDate(daysOff), [daysOff])
  const offSet = useMemo(() => new Set(daysOff.map((d) => d.date)), [daysOff])
  // D-646 AI 도우미에 보낼 자료는 단추를 눌렀을 때 만든다(그 묶음도 그때 받는다)
  const assistBuild = useCallback(async () => (await import('../services/aiAssist/builders')).calendarBundle({ today, events: buildAllSchedule(records, today), journal, clients: records, daysOff }), [today, records, journal, daysOff])
  const workdays = useMemo(() => monthWorkdays(ym[0], ym[1], offSet), [ym, offSet])
  const holidayYear = holidayYearToAdd(ym[0], ym[1], today, daysOff)
  const missingHolidays = useMemo(() => missingPublicHolidays(holidayYear, daysOff), [holidayYear, daysOff])
  const pickedOff = picked ? (offMap.get(picked) ?? []) : []

  const activeClients = useMemo(
    () => records.filter((r) => r.archivedAt === null).map((r) => ({ id: r.id, companyName: r.companyName, businessNumber: r.businessNumber, corporateNumber: r.corporateNumber })),
    [records],
  )

  /** 저장 중에 또 누르면(할 일로 · 미루기) 두 번 들어가지 않게 — 한 번에 하나(D-122) */
  const busyRef = useRef(false)
  const mutate = async (fn: () => Promise<unknown>, done?: string): Promise<boolean> => {
    if (busyRef.current) {
      // D-125: 조용히 무시하지 않는다 — 적은 글은 칸에 그대로 있다
      showToast('앞의 저장이 끝나는 중입니다. 잠시 뒤 다시 눌러 주세요.')
      return false
    }
    busyRef.current = true
    try {
      await fn()
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : '저장하지 못했습니다.')
      return false
    } finally {
      busyRef.current = false
    }
    // 저장은 됐는데 다시 읽기만 실패했으면 '됐다'
    try {
      setJournal(await listJournal(workspaceId))
    } catch {
      showToast('저장했습니다. 목록을 다시 읽지 못했습니다 — 잠시 뒤 새로고침해 주세요.')
      return true
    }
    if (done) showToast(done)
    return true
  }
  // D-975 확인 할 일(진단서 · 맞는 공고)을 눌렀을 때 — 들은 반응을 남기는 창(오늘 화면과 같은 훅 · 같은 저장 길)
  const pitchReply = usePitchReplySheet({ workspaceId, userId, clients: records, today, run: mutate, onClientSaved: (saved) => setRecords((rs) => rs.map((r) => (r.id === saved.id ? saved : r))) })

  // D-1007 지난 약속의 결과(오늘 화면 · 업체 화면과 같은 창)
  const appt = useApptResult({ workspaceId, userId, clients: records, today, onClientSaved: (saved) => setRecords((rs) => rs.map((r) => (r.id === saved.id ? saved : r))), onJournal: () => void listJournal(workspaceId).then(setJournal, () => undefined) })

  // D-1043 앞날 약속 — 길찾기 · 내 달력에 넣기
  const goOut = useGoOut({ workspaceId, clients: records, today, onSaved: (saved) => setRecords((rs) => rs.map((r) => (r.id === saved.id ? saved : r))) })

  /** D-150: 이번에 넣은 반복 할 일(실패 뒤 다시 누를 때 건너뛰려고) */
  const savedTodoKeys = useRef(new Set<string>())
  const clientNameOf = (id: string) => records.find((r) => r.id === id)?.companyName

  /** D-139: 빠른 적기 — 반복이면 날짜마다 한 줄 */
  const saveQuickTodos = (input: QuickTodoInput) =>
    mutate(
      async () => {
        // D-150: 반복 할 일을 넣다가 중간에 실패하면 다시 눌렀을 때 이미 들어간 날은 건너뛴다(예전에는 앞의 것이 두 번 들어갔다)
        // D-752 매일 고정 — 날짜마다 줄을 만들지 않고 한 줄(기한 없음 · 고정)
        if (input.daily) {
          await createJournalEntry(workspaceId, userId, { entryDate: today, entryType: 'follow_up', content: input.content, clientId: input.clientId, ...draftFields({ kind: input.kind, daily: true, dueDate: '' }) })
          return
        }
        const fields = draftFields({ kind: input.kind, dueDate: '' })
        for (const d of input.dates) {
          const key = `${input.clientId ?? ''}|${input.content}|${d}`
          if (savedTodoKeys.current.has(key)) continue
          await createJournalEntry(workspaceId, userId, { entryDate: today, entryType: 'follow_up', content: input.content, clientId: input.clientId, serviceKey: fields.serviceKey, dueDate: d })
          savedTodoKeys.current.add(key)
        }
        savedTodoKeys.current.clear()
      },
      input.daily
        ? '매일 할 일로 넣었습니다 — 날마다 오늘 화면 맨 위에 남아요.'
        : input.dates.length > 1
          ? `할 일 ${input.dates.length}개를 넣었습니다 (${dateLabel(input.dates[0])}부터).`
          : `${dateLabel(input.dates[0])}에 할 일을 넣었습니다.`,
    )
  const reloadDaysOff = async () => setDaysOff(await listDaysOff(workspaceId))
  const saveDaysOff = async (items: { date: string; name: string; kind: DayOffKind }[]): Promise<boolean> => {
    try {
      const n = await addDaysOff(workspaceId, items, daysOff)
      await reloadDaysOff()
      showToast(n > 0 ? `쉬는 날 ${n}일을 표시했습니다.` : '이미 표시된 날입니다.')
      return true
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : '표시하지 못했습니다.')
      return false
    }
  }
  const removeOff = async (d: DayOff): Promise<boolean> => {
    try {
      await removeDayOff(workspaceId, d.id)
      await reloadDaysOff()
      showToast(`${dateLabel(d.date)} '${d.name}' 표시를 지웠습니다.`)
      return true
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : '지우지 못했습니다.')
      return false
    }
  }

  /** 할 일 시트에서 고른 것을 실행한다 */
  const applyTodoAction = async (entry: JournalEntry, action: TodoAction, edits?: TodoEdits) => {
    // D-201: 같은 창에서 고친 내용 · 기한 · 업체가 있으면 상태와 함께 한 번에 저장한다.
    // 고친 것이 있으면 저장이 된 뒤에만 창을 닫는다(실패하면 적은 것이 창에 그대로 남는다).
    if (!edits || action === 'delete') setTodoPick(null)
    const base: Partial<JournalEntry> = { ...edits }
    let ok: boolean
    // D-486 더 나중 날로 옮기면 떠난 날에 흔적 — D-752 매일 고정에 걸린 저장은 흔적 없이
    const from = todoDay(entry)
    let to = edits?.dueDate || from
    const trailOk = !touchesDaily(entry, base)
    if (action === 'delete') ok = await mutate(() => deleteJournalEntry(entry), '지웠습니다.')
    else if (action === 'today') {
      to = today
      ok = await mutate(() => updateJournalEntry(entry, { ...base, dueDate: today, completed: false }), '오늘 할 일로 옮겼습니다.')
    } else if (action === 'tomorrow') {
      to = postponedDue(entry.dueDate, today)
      ok = await mutate(() => updateJournalEntry(entry, { ...base, dueDate: to, completed: false }), to === shiftDate(today, 1) ? '내일로 미뤘습니다.' : `${Number(to.slice(5, 7))}/${Number(to.slice(8, 10))} 로 하루 미뤘습니다.`)
    } else ok = await mutate(() => updateJournalEntry(entry, dailyPatch(entry, { ...base, completed: action === 'done' }, today, nowIso())), edits ? '저장했습니다.' : undefined)
    if (ok && action !== 'delete' && trailOk) recordMove(entry.id, from, to)
    if (ok && edits) setTodoPick(null)
  }


  /**
   * D-157: PC 에서 할 일을 끌어 다른 날짜 칸에 놓으면 그 날로 옮긴다(오른쪽 목록 · 칸 안의 할 일 줄).
   * 끝낸 할 일 · 같은 날은 그대로. 옮긴 날을 골라 목록이 따라가게 한다.
   */
  const TODO_DRAG = 'application/x-ax-todo'
  const [dropDay, setDropDay] = useState<string | null>(null)
  const dragTodo = (entry: JournalEntry) => ({
    draggable: !entry.completed,
    onDragStart: (e: DragEvent) => {
      e.dataTransfer.setData(TODO_DRAG, entry.id)
      e.dataTransfer.effectAllowed = 'move'
    },
    onDragEnd: () => setDropDay(null),
  })
  const moveTodo = (id: string, day: string) => {
    setDropDay(null)
    const entry = journal.find((x) => x.id === id)
    if (!entry || entry.dueDate === day || entry.completed) return
    void mutate(() => updateJournalEntry(entry, { dueDate: day }), `'${entry.content.slice(0, 20)}' — ${Number(day.slice(5, 7))}월 ${Number(day.slice(8))}일로 옮겼습니다.`).then((ok) => {
      if (!ok) return
      recordMove(entry.id, todoDay(entry), day)
      setPicked(day)
    })
  }

  // D-757 주간 · 월간 · 연간
  const [view, setView] = useState<CalView>(readCalView)
  const changeView = (v: CalView) => {
    setView(v)
    try {
      writeRaw(CAL_VIEW_KEY, v)
    } catch {
      // 기억만 못 할 뿐 이번 화면은 바뀐다
    }
    // 주간으로 갈 때 고른 날이 보던 달 밖이면 그 달 안으로(오늘이 그 달이면 오늘 · 아니면 1일)
    if (v === 'week' && !(picked ?? '').startsWith(monthPrefix)) setPicked(today.startsWith(monthPrefix) ? today : `${monthPrefix}-01`)
  }
  /** 주간은 고른 날이 든 주 — 지난주 · 다음 주는 고른 날을 7일씩 옮긴다(오른쪽 그날 목록도 따라감) */
  const weekDays = useMemo(() => weekGrid(picked ?? today), [picked, today])
  const shiftPeriod = (delta: number) => {
    if (view === 'year') return setYm([ym[0] + delta, ym[1]])
    if (view === 'month') return setYm(shiftMonth(ym[0], ym[1], delta))
    const next = addDays(picked ?? today, delta * 7)
    setPicked(next)
    setYm([Number(next.slice(0, 4)), Number(next.slice(5, 7))])
  }
  const periodLabel = view === 'year' ? `${ym[0]}년` : view === 'week' ? weekLabel(weekDays) : `${ym[0]}년 ${ym[1]}월`
  const inPeriod = (date: string) => (view === 'year' ? date.startsWith(`${ym[0]}-`) : view === 'week' ? weekDays.includes(date) : date.startsWith(monthPrefix))

  const monthEvents = events.filter((e) => inPeriod(e.date))
  const monthOpen = monthEvents.filter((e) => !e.done)

  /** 그날 칸에 보일 줄 — 할 일 → 업체 일정 → 미룬 흔적, 끝낸 것은 맨 뒤(월간 · 주간 · 휴대폰 주간 목록이 같은 줄) */
  const linesFor = (d: string) => {
    const todos = todosByDate.get(d) ?? []
    const list = byDate.get(d) ?? []
    const moved = ghosts.get(d) ?? []
    // PC 칸: 할 일 → 업체 일정 순으로 3줄까지, 나머지는 +n건
    // D-157: 끝낸 것은 맨 뒤로 — 끝낸 할 일 셋이 열린 업체 일정을 '+n건' 으로 밀어내지 않게
    // D-486 미룬 흔적은 열린 일 다음(끝낸 것보다 앞) — 옅은 주황 '→ 11/2'
    return [
      ...todos.map((t) => ({ key: t.id, kind: 'todo' as const, title: t.content, who: shortName(clientNameOfId(t.clientId)), done: t.completed, entry: t, movedTo: '' })),
      ...list.map((e) => ({ key: e.id, kind: e.kind, title: e.title, who: shortName(e.clientName), done: e.done, entry: null as JournalEntry | null, movedTo: '' })),
      ...moved.map((g) => ({ key: `m${g.entry.id}`, kind: 'moved' as const, title: g.entry.content, who: `→ ${shortDay(g.movedTo)}로 미룸`, done: false, entry: null as JournalEntry | null, movedTo: g.movedTo })),
    ].sort((a, b) => (a.done ? 2 : a.kind === 'moved' ? 1 : 0) - (b.done ? 2 : b.kind === 'moved' ? 1 : 0))
  }
  type CellLine = ReturnType<typeof linesFor>[number]
  /** 줄 앞 점 색 — 휴대폰 주간 목록 · 연간 칸 */
  const lineDot = (l: CellLine) => {
    if (l.done) return 'bg-slate-200'
    if (l.kind === 'moved') return 'bg-orange-300'
    if (l.kind === 'todo') {
      const m = l.entry ? markOf(marks, l.entry.id) : null
      if (m) return MARK_BG[m]
      return l.entry && isPersonalEntry(l.entry) ? 'bg-sky-400' : l.entry && isCompanyEntry(l.entry) ? 'bg-teal-500' : 'bg-brand-500'
    }
    return SCHEDULE_KIND_CLASS[l.kind].dot
  }
  const dayNumberTone = (d: string, inSpan: boolean) => {
    const dow = new Date(`${d}T00:00:00Z`).getUTCDay()
    return d === today ? 'bg-brand-600 text-white' : !inSpan ? 'text-slate-400' : offMap.get(d) || dow === 0 ? 'text-weekday-sun' : dow === 6 ? 'text-weekday-sat' : 'text-slate-700'
  }
  /** 날짜 칸 하나 — 월간(42칸) · 주간 PC(7칸, 더 높게 · 줄 8개까지) */
  const dayCell = (d: string, inSpan: boolean, tall: boolean) => {
    const list = byDate.get(d) ?? []
    const isPicked = d === picked
    const off = offMap.get(d)
    const todos = todosByDate.get(d) ?? []
    const moved = ghosts.get(d) ?? []
    const lines = linesFor(d)
    const maxLines = tall ? 8 : 3
    return (
      <button
        key={d}
        type="button"
        data-date={d}
        data-off={off ? 'true' : undefined}
        title={off ? `${off.map((o) => o.name).join(' · ')} — 한 번 더 누르면 바로 적기` : '한 번 더 누르면 바로 적기'}
        // D-139: 고른 날을 한 번 더 누르면(두 번 누르기) 바로 적는 창
        onClick={() => (isPicked ? setQuick({ date: d, tab: 'todo' }) : setPicked(d))}
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes(TODO_DRAG)) return
          e.preventDefault()
          e.dataTransfer.dropEffect = 'move'
          if (dropDay !== d) setDropDay(d)
        }}
        onDragLeave={() => setDropDay((v) => (v === d ? null : v))}
        onDrop={(e) => {
          const id = e.dataTransfer.getData(TODO_DRAG)
          if (!id) return
          e.preventDefault()
          moveTodo(id, d)
        }}
        data-drop={dropDay === d ? 'true' : undefined}
        // D-158: 휴대폰은 칸을 낮게(점만) — 달력이 세로로 길어 그날 할 일이 너무 늦게 보였다(대표)
        className={`flex min-h-[3.25rem] min-w-0 flex-col items-center gap-0.5 border-r border-b lg:items-stretch lg:gap-1 lg:p-1 ${tall ? 'lg:min-h-[15rem]' : 'lg:min-h-[6.75rem]'} border-slate-100 p-1 text-left last:border-r-0 ${
          inSpan ? 'bg-white' : 'bg-slate-50/60'
        } ${off && !inSpan ? 'opacity-60' : ''} ${isPicked ? 'ring-2 ring-brand-400 ring-inset' : ''} ${dropDay === d ? 'bg-brand-100 ring-2 ring-brand-600 ring-inset' : ''} hover:bg-brand-50/40`}
      >
        <span className={`inline-flex size-6 shrink-0 items-center justify-center rounded-full text-[0.875rem] font-semibold ${dayNumberTone(d, inSpan)}`}>
          {Number(d.slice(8))}
        </span>
        {/* 쉬는 날은 일요일처럼 날짜 숫자만 빨갛게(D-139 대표: 빗금은 과하다). 좁은 화면은 이름이 잘려서 달력 아래 '이 달 쉬는 날' 에 */}
        {off && (
          <span className="t-meta hidden max-w-full truncate leading-tight font-semibold text-weekday-sun lg:block" data-testid="day-off-label">
            {off[0].name}
          </span>
        )}
        {/* 좁은 화면에서는 업체명이 '한..' 처럼 잘려 쓸모가 없다.
            점만 찍고 내용은 아래 그날 목록에서 읽게 한다. */}
        <span className="mt-0.5 flex flex-wrap gap-0.5 lg:hidden">
          {/* 내가 적은 할 일은 브랜드색 점으로 — 마감(회사 일정)과 구분된다 */}
          {/* D-210: 끝낸 할 일은 회색 점(업체 일정처럼) — 다 끝낸 날이 할 일 남은 날처럼 보이지 않게 */}
          {todos.slice(0, 3).map((t) => (
            <span key={`t${t.id}`} aria-hidden="true" data-done={t.completed ? '1' : '0'} data-personal={isPersonalEntry(t) ? '1' : undefined} data-company={isCompanyEntry(t) ? '1' : undefined} data-mark={markOf(marks, t.id) ?? undefined} className={`size-1.5 rounded-full ${t.completed ? 'bg-slate-200' : markOf(marks, t.id) ? MARK_BG[markOf(marks, t.id) as keyof typeof MARK_BG] : isPersonalEntry(t) ? 'bg-sky-400' : isCompanyEntry(t) ? 'bg-teal-500' : 'bg-brand-500'}`} />
          ))}
          {list.slice(0, 4).map((e) => (
            <span
              key={e.id}
              aria-hidden="true"
              className={`size-1.5 rounded-full ${e.done ? 'bg-slate-200' : SCHEDULE_KIND_CLASS[e.kind].dot}`}
            />
          ))}
          {/* D-486 미룬 흔적 — 옅은 주황 점 */}
          {moved.slice(0, 2).map((g) => (
            <span key={`m${g.entry.id}`} aria-hidden="true" data-moved="1" className="size-1.5 rounded-full bg-orange-300" />
          ))}
        </span>
        {/* D-156: '할 일 4' 숫자 대신 무슨 일인지 — 윗줄 할 일(진하게), 아랫줄 업체(작게). 내가 적은 할 일은 진한 브랜드색, 업체 일정은 종류색 */}
        <span className="hidden min-w-0 flex-col gap-0.5 lg:flex" data-testid="cell-lines">
          {lines.slice(0, maxLines).map((l) => (
            <span
              key={l.key}
              title={l.who ? `${l.who} · ${l.title}` : l.title}
              data-kind={l.kind}
              data-moved-to={l.movedTo || undefined}
              {...(l.entry ? dragTodo(l.entry) : {})}
              data-personal={l.entry && isPersonalEntry(l.entry) ? '1' : undefined}
              data-company={l.entry && isCompanyEntry(l.entry) ? '1' : undefined}
              className={`flex min-w-0 flex-col rounded border px-1 py-0.5 leading-tight ${
                l.done
                  ? 'border-slate-100 bg-white text-slate-400 line-through'
                  : l.kind === 'moved'
                    ? 'border-orange-200 bg-orange-50 text-orange-900' // D-486 대표 지시 — 미룬 흔적은 연한 주황
                  : l.kind === 'todo'
                    ? l.entry && isPersonalEntry(l.entry)
                      ? 'border-sky-300 bg-sky-50 text-sky-900' // 2026-11-02 개인 일정은 아주 연한 하늘색
                      : l.entry && isCompanyEntry(l.entry)
                        ? 'border-teal-600 bg-teal-600 text-white' // D-752 내 회사 일은 청록(업무 파랑과 가르기)
                        : 'border-brand-600 bg-brand-600 text-white'
                    : SCHEDULE_KIND_CLASS[l.kind].cell
              }`}
            >
              {/* 두 줄까지 — 한 줄로 자르면 '대표님…' 처럼 무슨 일인지 안 보였다 */}
              <span className="t-meta line-clamp-2 font-semibold [overflow-wrap:anywhere]">
                {l.entry && markOf(marks, l.entry.id) && (
                  <span aria-label="중요" data-testid="cell-mark" className={`mr-1 inline-block size-2 rounded-full align-middle ring-1 ring-white ${MARK_BG[markOf(marks, l.entry.id) as keyof typeof MARK_BG]}`} />
                )}
                {l.title}
              </span>
              {l.who && <span className="t-meta truncate opacity-80">{l.who}</span>}
            </span>
          ))}
          {lines.length > maxLines && <span className="t-meta px-1 font-semibold text-slate-600">+{lines.length - maxLines}건 더</span>}
        </span>
      </button>
    )
  }
  /** D-757 연간 — 열두 달 작은 달력. 달 이름(휴대폰은 달 칸 전체)을 누르면 그 달 월간 · PC 는 날을 누르면 오른쪽 그날 목록 */
  const pickFromYear = (d: string) => {
    setPicked(d)
    setYm([Number(d.slice(0, 4)), Number(d.slice(5, 7))])
  }

  const toggleKind = (k: ScheduleKind) =>
    setHidden((s) => {
      const next = new Set(s)
      if (next.has(k)) next.delete(k)
      else next.add(k)
      return next
    })

  // U5(D-542) AI 도우미는 머리 오른쪽 단추 하나 — 화면 꾸미기에서 'AI 도우미' 를 숨기면 단추도 숨는다(꾸미기 열쇠 calendar:assist 그대로)
  const calLayout = usePageLayout('calendar')
  const assistShown = visibilityOf(calLayout, 'assist') === 'show'

  if (missed)
    return (
      <div className="flex flex-col gap-5">
        <PageHeader title="일정" descriptionAsHint description="모든 업체의 마감·신청·수금·서류 만료를 한 달력에서 봅니다." nav={<ScheduleTabs />} />
        <LoadFailed busy={loading} onRetry={() => void load()} />
      </div>
    )

  return (
    // D-692 휴대폰은 맨 아래 내용이 떠 있는 [+ 적기] 에 가리지 않게 아래 여백
    <div className={`flex flex-col gap-5 ${phone ? 'pb-20' : ''}`}>
      <PageHeader
        title="일정"
        descriptionAsHint
        description="모든 업체의 마감·신청·수금·서류 만료를 한 달력에서 봅니다."
        nav={<ScheduleTabs />}
        actions={
          <>
            {/* U5(D-542) 예전 띠의 질문 단추(이번 주 한눈에 · 빡빡한 날 · 꼭 지킬 마감 · 직접 묻기)는 누르면 열리는 판 안에 그대로 */}
            {assistShown && (
              <Suspense fallback={null}>
                <AiAssist variant="button" page="calendar" title="일정" presets={['calendar.week', 'calendar.busy', 'calendar.month']} build={assistBuild} onRecorded={() => void listJournal(workspaceId).then(setJournal).catch(() => undefined)} />
              </Suspense>
            )}
            {/* D-139: 어디서든 바로 적기 — 고른 날(없으면 오늘). D-692 휴대폰은 오른쪽 아래 떠 있는 [+ 적기](아래) · [오늘로] 는 달 이름 줄의 [오늘] */}
            {!phone && (
              <Button variant="primary" onClick={() => setQuick({ date: picked ?? today, tab: 'todo' })} data-testid="calendar-quick-open" data-guide="fn-calendar-add">
                <Plus aria-hidden="true" className="size-4" />
                적기
              </Button>
            )}
          </>
        }
      />
      {/* D-692(토스처럼 ⑤) 휴대폰 [적기] — 오른쪽 아래 떠 있는 단추 하나(아래 메뉴 위). 글자도 함께(D-127 아이콘만 두지 않는다) */}
      {phone && (
        <button
          type="button"
          onClick={() => setQuick({ date: picked ?? today, tab: 'todo' })}
          data-testid="calendar-quick-open"
          data-guide="fn-calendar-add"
          className="tap no-print fixed right-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] z-30 inline-flex h-13 items-center gap-1.5 rounded-full bg-brand-600 px-5 text-[1rem] font-bold text-white shadow-(--shadow-overlay) hover:bg-brand-700"
        >
          <Plus aria-hidden="true" className="size-5" />
          적기
        </button>
      )}
      {/* D-287 화면 꾸미기 — 칸 순서 · 오늘만 숨기기 · 계속 숨기기(경로 줄 [화면 꾸미기]) */}
      <ArrangeArea page="calendar" title="일정" className="flex flex-col gap-5">
        {/*
          D-239 일정 AI 도우미 — U5(D-542) 띠 대신 머리 오른쪽 [AI 도우미] 단추(위 PageHeader). 칸 자리는 비워 두고
          꾸미기 창의 'AI 도우미' 줄은 남긴다 — 숨기기 · 다시 보이기가 그 단추에 걸린다(저장된 꾸미기 그대로).
        */}
        <ArrangeItem id="assist" label="AI 도우미" hint="머리 오른쪽 [AI 도우미] 단추 — 숨기면 단추도 숨어요">
          {null}
        </ArrangeItem>
        <ArrangeItem id="month" label="달력 · 선택한 날" hint="달 이동 · 종류 · 달력 · 그날 할 일 · 업체 일정">
          {/* D-631 칸 안의 것들 사이를 띄운다 — 종류 칩 줄과 달력이 틈 없이 붙어 있었다(꾸미기 칸은 안의 간격을 주지 않는다) */}
          <div className="flex flex-col gap-3">
          {/* D-692(토스처럼 ⑤) 달력 위는 달 이름 한 줄만 — 남은 일정 · 공휴일 넣기 · 종류 거르기는 달력 바로 아래(예전 다섯 줄 뒤에 달력이 469px 에서 시작) */}
          <div className="flex flex-wrap items-center gap-1 sm:gap-2">
            {/* D-757 주간 · 월간 · 연간 — 회색 판 + 흰 칸 하나(휴대폰은 맨 위 한 줄 · PC 는 이 줄 오른쪽 끝) */}
            <div role="group" aria-label="달력 보기" data-testid="calendar-view" data-view={view} data-guide="fn-calendar-view" className="order-first mb-1 grid w-full grid-cols-3 gap-0.5 rounded-full bg-slate-100 p-0.5 sm:order-last sm:mb-0 sm:ml-auto sm:w-auto">
              {CAL_VIEWS.map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={view === v}
                  data-view={v}
                  onClick={() => changeView(v)}
                  className={`tap t-sub inline-flex min-h-9 items-center justify-center rounded-full px-3.5 font-semibold ${view === v ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
                >
                  {CAL_VIEW_LABEL[v]}
                </button>
              ))}
            </div>
            <button
              type="button"
              aria-label={PREV_LABEL[view][1]}
              onClick={() => shiftPeriod(-1)}
              data-testid="calendar-prev"
              className="tap t-sub inline-flex min-h-10 items-center gap-0.5 rounded-(--radius-control) pr-2 pl-1 font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 sm:pr-2.5 sm:pl-1.5"
            >
              {/* D-127: 화살표만 두지 않는다 — 무엇을 하는지 글로 · D-702 토스처럼 테두리 없는 글자 단추(달 이름이 주인공) */}
              <ChevronLeft aria-hidden="true" className="size-4" />
              {PREV_LABEL[view][0]}
            </button>
            <span className={`shrink-0 grow text-center font-bold whitespace-nowrap text-slate-900 sm:grow-0 sm:min-w-[6.5rem] ${view === 'week' ? 'text-[1rem]' : 'text-[1.2rem]'}`} data-testid="calendar-month-label">
              {periodLabel}
            </span>
            <button
              type="button"
              aria-label={NEXT_LABEL[view][1]}
              onClick={() => shiftPeriod(1)}
              data-testid="calendar-next"
              className="tap t-sub inline-flex min-h-10 items-center gap-0.5 rounded-(--radius-control) pr-1 pl-2 font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 sm:pr-1.5 sm:pl-2.5"
            >
              {NEXT_LABEL[view][0]}
              <ChevronRight aria-hidden="true" className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                const [y, m] = today.split('-')
                setYm([Number(y), Number(m)])
                setPicked(today)
              }}
              data-testid="calendar-today"
              className="tap t-sub inline-flex min-h-10 shrink-0 items-center rounded-full border border-slate-200 bg-white px-2.5 font-semibold text-slate-700 hover:bg-slate-50 sm:px-3"
            >
              오늘
            </button>
          </div>

          {loadError && (
            <p role="alert" className="flex flex-wrap items-center gap-2 rounded-(--radius-control) border border-slate-200 bg-white px-4 py-3 text-[0.9375rem] text-danger-700">
              일정을 불러오지 못했습니다 — {loadError}
              <button type="button" onClick={() => void load()} className="tap font-semibold underline">
                다시 불러오기
              </button>
            </p>
          )}
          {loading ? (
            <p className="rounded-(--radius-panel) border border-slate-200 bg-white px-5 py-10 text-[0.9375rem] text-slate-500">
              불러오는 중…
            </p>
          ) : (
            <>
              {/* D-156: PC 에서는 달력을 왼쪽에 줄여 두고 고른 날의 할 일을 오른쪽에 — 한눈에. 휴대폰은 위아래 그대로 */}
              <div className="flex flex-col gap-5 xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(19rem,22rem)] xl:items-start">
              <div className="flex min-w-0 flex-col gap-5">
              {/* 달력 — D-757 주간 · 월간 · 연간 */}
              {view === 'year' ? (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4" data-testid="year-calendar">
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
                    const prefix = `${ym[0]}-${String(m).padStart(2, '0')}`
                    const grid = monthGrid(ym[0], m)
                    const open = grid.filter((d) => d.startsWith(prefix)).reduce((n, d) => n + linesFor(d).filter((l) => !l.done && l.kind !== 'moved').length, 0)
                    const openMonth = () => {
                      setYm([ym[0], m])
                      changeView('month')
                    }
                    const head = (
                      <span className="mb-1 flex w-full items-baseline justify-between gap-1 px-1 py-0.5">
                        <span className={`t-card font-bold ${prefix === today.slice(0, 7) ? 'text-brand-700' : 'text-slate-900'}`}>{m}월</span>
                        {open > 0 && <span className="t-meta shrink-0 text-slate-500">{open}건</span>}
                      </span>
                    )
                    const days7 = (
                      <span className="grid grid-cols-7 text-center">
                        {WEEKDAYS.map((w, i) => (
                          <span key={w} aria-hidden="true" className={`text-[0.6875rem] leading-5 font-medium ${i === 0 ? 'text-weekday-sun' : i === 6 ? 'text-weekday-sat' : 'text-slate-400'}`}>
                            {w}
                          </span>
                        ))}
                        {grid.map((d) => {
                          if (!d.startsWith(prefix)) return <span key={d} aria-hidden="true" className="h-7" />
                          const ls = linesFor(d).filter((l) => !l.done && l.kind !== 'moved')
                          const inner = (
                            <>
                              <span className={`inline-flex size-5 items-center justify-center rounded-full text-[0.75rem] leading-none ${ls.length ? 'font-bold' : 'font-medium'} ${dayNumberTone(d, true)}`}>{Number(d.slice(8))}</span>
                              {ls.length > 0 && <span aria-hidden="true" className={`mt-px size-1 rounded-full ${lineDot(ls[0])}`} />}
                            </>
                          )
                          // 휴대폰은 날 하나하나가 손가락보다 작다 — 날은 보기만, 누르면 그 달(달 칸 전체가 단추)
                          return phone ? (
                            <span key={d} data-date={d} data-items={ls.length || undefined} className="flex h-7 min-w-0 flex-col items-center pt-0.5">
                              {inner}
                            </span>
                          ) : (
                            <button
                              key={d}
                              type="button"
                              data-date={d}
                              data-items={ls.length || undefined}
                              aria-label={`${Number(d.slice(5, 7))}월 ${Number(d.slice(8))}일${ls.length ? ` · ${ls.length}건` : ''}`}
                              onClick={() => pickFromYear(d)}
                              className={`flex h-7 min-w-0 flex-col items-center justify-start rounded-md pt-0.5 hover:bg-slate-100 ${d === picked ? 'ring-2 ring-brand-400 ring-inset' : ''}`}
                            >
                              {inner}
                            </button>
                          )
                        })}
                      </span>
                    )
                    return phone ? (
                      <button key={m} type="button" data-month={m} data-testid="year-month-open" onClick={openMonth} aria-label={`${m}월 보기${open ? ` · ${open}건` : ''}`} className="flex min-w-0 flex-col rounded-(--radius-panel) border border-slate-200 bg-white p-2 text-left hover:bg-slate-50">
                        {head}
                        {days7}
                      </button>
                    ) : (
                      <div key={m} data-month={m} className="min-w-0 rounded-(--radius-panel) border border-slate-200 bg-white p-2.5">
                        <button type="button" onClick={openMonth} data-testid="year-month-open" className="tap w-full rounded-(--radius-control) text-left hover:bg-slate-50">
                          {head}
                        </button>
                        {days7}
                      </div>
                    )
                  })}
                </div>
              ) : view === 'week' && phone ? (
                /* 휴대폰 주간 — 일곱 날을 한 줄씩(칸이 좁아 점만 보이던 것 대신 무슨 일인지 글로) */
                <ul className="overflow-hidden rounded-(--radius-panel) border border-slate-200 bg-white" data-testid="week-agenda">
                  {weekDays.map((d) => {
                    const ls = linesFor(d)
                    const off = offMap.get(d)
                    const dow = new Date(`${d}T00:00:00Z`).getUTCDay()
                    return (
                      <li key={d} className="border-b border-slate-100 last:border-b-0">
                        <button
                          type="button"
                          data-date={d}
                          onClick={() => (d === picked ? setQuick({ date: d, tab: 'todo' }) : setPicked(d))}
                          className={`tap flex w-full min-w-0 items-start gap-3 px-3 py-2.5 text-left hover:bg-slate-50 ${d === picked ? 'ring-2 ring-brand-400 ring-inset' : ''}`}
                        >
                          <span className="flex w-9 shrink-0 flex-col items-center gap-0.5">
                            <span className={`t-meta font-semibold ${dow === 0 || off ? 'text-weekday-sun' : dow === 6 ? 'text-weekday-sat' : 'text-slate-500'}`}>{WEEKDAYS[dow]}</span>
                            <span className={`inline-flex size-7 items-center justify-center rounded-full text-[0.9375rem] font-bold ${dayNumberTone(d, true)}`}>{Number(d.slice(8))}</span>
                          </span>
                          <span className="flex min-w-0 flex-1 flex-col gap-1 pt-0.5">
                            {off && <span className="t-meta font-semibold text-weekday-sun">{off.map((o) => o.name).join(' · ')}</span>}
                            {ls.slice(0, 4).map((l) => (
                              <span key={l.key} data-kind={l.kind} className={`t-sub flex min-w-0 items-center gap-1.5 ${l.done ? 'text-slate-400 line-through' : 'text-slate-800'}`}>
                                <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${lineDot(l)}`} />
                                <span className="min-w-0 truncate">{l.title}</span>
                                {l.who && <span className="t-meta max-w-[40%] shrink-0 truncate text-slate-500">{l.who}</span>}
                              </span>
                            ))}
                            {ls.length > 4 && <span className="t-meta font-semibold text-slate-600">+{ls.length - 4}건 더</span>}
                            {ls.length === 0 && !off && <span className="t-meta text-slate-400">일정 없음</span>}
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <div className="overflow-hidden rounded-(--radius-panel) border border-slate-200 bg-white" data-testid="month-calendar" data-view={view}>
                  <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/80">
                    {WEEKDAYS.map((w, i) => (
                      <div
                        key={w}
                        className={`py-2 text-center text-[0.875rem] font-semibold ${
                          i === 0 ? 'text-weekday-sun' : i === 6 ? 'text-weekday-sat' : 'text-slate-600'
                        }`}
                      >
                        {w}
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7">{view === 'week' ? weekDays.map((d) => dayCell(d, true, true)) : days.map((d) => dayCell(d, d.startsWith(monthPrefix), false))}</div>
                </div>
              )}

              {/* D-692 달력 아래 한 줄 — 남은 일정 · 영업일 · [종류 n/m ▾] · 공휴일 넣기(D-139 자동으로 깔지 않고 대표가 보고 넣는다) */}
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <span className="t-sub min-w-0 flex-1 text-slate-500" data-testid="calendar-month-summary">
                    {view === 'month' ? (
                      <>
                        <span className="whitespace-nowrap">이 달 남은 일정 {monthOpen.length}건</span> · <span className="whitespace-nowrap">영업일 {workdays.workdays}일</span>
                        {workdays.weekdayOffs > 0 && <span className="whitespace-nowrap text-danger-700"> · 평일 쉬는 날 {workdays.weekdayOffs}일</span>}
                      </>
                    ) : (
                      <span className="whitespace-nowrap">{view === 'week' ? '이 주' : `${ym[0]}년`} 남은 일정 {monthOpen.length}건</span>
                    )}
                  </span>
                  <button
                    type="button"
                    aria-expanded={kindsOpen || hidden.size > 0}
                    onClick={() => setKindsOpen((v) => !(v || hidden.size > 0))}
                    data-testid="calendar-kinds-toggle"
                    className="tap t-sub inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-white px-3 font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    종류 {KINDS.length - hidden.size}/{KINDS.length}
                    <ChevronDown aria-hidden="true" className={`size-4 transition-transform ${kindsOpen || hidden.size > 0 ? 'rotate-180' : ''}`} />
                  </button>
                </div>
                {/* 종류 칩 — 펼치면 줄바꿈으로 다 보임(예전에는 옆으로 밀어야 보이던 한 줄 · 오른쪽 잘림) */}
                <div className={`flex-wrap gap-1.5 ${kindsOpen || hidden.size > 0 ? 'flex' : 'hidden'}`} data-testid="calendar-kind-chips">
                  {KINDS.map((k) => {
                    const on = !hidden.has(k)
                    return (
                      <button
                        key={k}
                        type="button"
                        aria-pressed={on}
                        onClick={() => toggleKind(k)}
                        className={`tap inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[0.875rem] font-medium whitespace-nowrap ${
                          on ? SCHEDULE_KIND_CLASS[k].chip : 'border-slate-200 bg-white text-slate-400'
                        }`}
                      >
                        <span aria-hidden="true" className={`size-2 rounded-full ${on ? SCHEDULE_KIND_CLASS[k].dot : 'bg-slate-300'}`} />
                        {SCHEDULE_KIND_LABEL[k]}
                      </button>
                    )
                  })}
                </div>
                {missingHolidays.length > 0 && (
                  <button type="button" onClick={() => setHolidayImport(true)} data-testid="holiday-import-open" data-guide="fn-calendar-holiday" className="tap t-sub inline-flex min-h-10 items-center gap-1 self-start rounded-(--radius-control) px-1 font-semibold text-brand-700 hover:underline">
                    {holidayYear}년 공휴일 넣기 ({missingHolidays.length}일)
                    <ChevronRight aria-hidden="true" className="size-4" />
                  </button>
                )}
              </div>

              {/* D-139: 이 달 쉬는 날 — 누르면 그날로 */}
              {view === 'month' && daysOff.some((d) => d.date.startsWith(monthPrefix)) && (
                <div className="flex flex-wrap items-center gap-1.5" data-testid="month-days-off">
                  <span className="t-sub mr-1 font-semibold text-slate-700">이 달 쉬는 날</span>
                  {daysOff
                    .filter((d) => d.date.startsWith(monthPrefix))
                    .map((d) => (
                      <button key={d.id} type="button" onClick={() => setPicked(d.date)} className="tap t-sub rounded-full border border-slate-200 bg-white px-2.5 py-1 font-medium text-weekday-sun hover:bg-slate-50">
                        {Number(d.date.slice(5, 7))}/{Number(d.date.slice(8))} {d.name}
                      </button>
                    ))}
                </div>
              )}

              {/*
                선택한 날.
                위는 내가 적은 할 일(고칠 수 있는 것), 아래는 업체에서 자동으로 올라온
                마감(고칠 수 없는 것). 순서가 곧 "내가 뭘 할 수 있나" 다.
              */}
              </div>
              <section aria-label="선택한 날짜" className="flex min-w-0 flex-col gap-4 xl:sticky xl:top-20 xl:max-h-[calc(100dvh-6rem)] xl:overflow-y-auto xl:rounded-(--radius-panel) xl:border xl:border-slate-200 xl:bg-white xl:p-4" data-testid="picked-panel">
                <div className="flex flex-col gap-2">
                  <HintTip tip={hintFor('그날 할 일')} label="고른 날 할 일">
                  <h2 className="text-[1.2rem] font-bold text-slate-900">
                    {picked ? `${Number(picked.slice(5, 7))}월 ${Number(picked.slice(8))}일 할 일` : '날짜를 선택하세요'}
                    {picked && pickedTodos.length > 0 && (
                      <span className="ml-2 text-[0.9375rem] font-medium text-slate-500">{pickedTodos.length}건</span>
                    )}
                  </h2>
                  </HintTip>
                  {picked && (
                    <>
                      {/* D-139: 쉬는 날 · 쉬는 날 마감 */}
                      {pickedOff.length > 0 && (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-(--radius-control) border border-slate-200 bg-white px-4 py-2.5" data-testid="picked-day-off">
                          <span className="t-body font-bold text-weekday-sun">쉬는 날 · {pickedOff.map((o) => o.name).join(' · ')}</span>
                          <button type="button" onClick={() => setQuick({ date: picked, tab: 'off' })} className="tap t-sub ml-auto font-semibold text-slate-700 underline">
                            고치기 · 지우기
                          </button>
                        </div>
                      )}
                      {(pickedOff.length > 0 || [0, 6].includes(new Date(`${picked}T00:00:00Z`).getUTCDay())) && pickedEvents.some((e) => !e.done) && (
                        <p className="t-sub flex items-start gap-2 break-keep rounded-(--radius-control) border border-slate-200 bg-white px-4 py-2.5 text-warning-800" data-testid="picked-off-deadline">
                          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                          <span>
                            쉬는 날에 걸린 업체 마감이 {pickedEvents.filter((e) => !e.done).length}건 있습니다
                            {prevWorkday(picked, offSet) ? ` — 전 영업일 ${dateLabel(prevWorkday(picked, offSet) as string)}까지 챙기세요.` : '.'}
                          </span>
                        </p>
                      )}
                      {/*
                        D-631 진한 단추는 머리의 [적기] 하나만 — 같은 창을 여는 진한 단추가 한 화면에 둘이었다(이쪽은 흰 단추로).
                        PC 오른쪽 판에서는 두 단추가 한 줄에 안 들어가 폭이 다른 채 쌓였다 — 판 폭에 맞춰 나란히 쌓는다(휴대폰은 한 줄 그대로).
                      */}
                      {/* D-702 토스처럼 — 흰 단추 둘이 쌓이던 자리를 글자 단추 한 줄로(적는 칸은 바로 아래 '할 일 적기' 하나가 주인공) */}
                      <div className="flex flex-wrap items-center gap-x-1 gap-y-1">
                        <button type="button" onClick={() => setQuick({ date: picked, tab: 'todo' })} data-testid="picked-quick-todo" className="tap t-sub inline-flex min-h-10 items-center gap-1 rounded-(--radius-control) px-2 font-semibold text-brand-700 hover:bg-slate-100">
                          <Plus aria-hidden="true" className="size-4" />이 날에 적기 · 반복
                        </button>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        <button type="button" onClick={() => setQuick({ date: picked, tab: 'off' })} data-testid="picked-quick-off" data-guide="fn-calendar-dayoff" className="tap t-sub inline-flex min-h-10 items-center rounded-(--radius-control) px-2 font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900">
                          {pickedOff.length > 0 ? '쉬는 날 고치기' : '쉬는 날로 표시'}
                        </button>
                      </div>
                      <TodoComposer
                        draftKey="calendar"
                        date={picked}
                        clients={activeClients}
                        onAdd={(draft) =>
                          mutate(
                            () =>
                              createJournalEntry(workspaceId, userId, {
                                entryDate: today,
                                entryType: 'follow_up',
                                content: draft.content,
                                clientId: draft.clientId,
                                // D-752 종류(업무 · 내 회사 일 · 개인 일정) · 매일 고정
                                ...draftFields(draft),
                              }),
                            draft.daily ? '매일 할 일로 넣었습니다 — 날마다 맨 위에 남아요.' : '할 일을 넣었습니다.',
                          )
                        }
                      />
                      <PrivateNote />
                      {pickedTodos.some((t) => !t.completed) && (
                        <p className="t-sub hidden break-keep text-slate-500 lg:block" data-testid="drag-hint">할 일을 끌어 왼쪽 달력의 다른 날짜에 놓으면 그 날로 옮겨져요.</p>
                      )}
                      {/* D-486 이 날 하려다 미룬 것 — 옅은 주황 · 누르면 그 할 일 창(지금 날짜에서) */}
                      {pickedGhosts.length > 0 && (
                        <div className="flex flex-col gap-1.5" data-testid="picked-moved">
                          <p className="t-sub font-semibold text-orange-800">이 날 하려다 미룬 것 {pickedGhosts.length}건</p>
                          <ul className="flex flex-col gap-1.5">
                            {pickedGhosts.map((g) => (
                              <li key={g.entry.id}>
                                <button
                                  type="button"
                                  onClick={() => setTodoPick(g.entry)}
                                  data-testid="moved-row"
                                  className="tap flex w-full min-w-0 items-center gap-2 rounded-(--radius-control) border border-orange-200 bg-orange-50 px-3 py-2 text-left hover:bg-orange-100/60"
                                >
                                  <span className={`t-sub min-w-0 flex-1 break-keep [overflow-wrap:anywhere] ${g.entry.completed ? 'text-slate-500 line-through' : 'text-orange-950'}`}>{g.entry.content}</span>
                                  <span className="t-meta shrink-0 font-semibold whitespace-nowrap text-orange-700">→ {shortDay(g.movedTo)}로 미룸{g.entry.completed ? ' · 끝냄' : ''}</span>
                                </button>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {/* D-752 오늘을 고르면 매일 고정 할 일도 맨 위에(기한이 없어 달력 칸에는 안 그린다) */}
                      {picked === today && pickedDaily.length > 0 && (
                        <div className="flex flex-col gap-1.5" data-testid="picked-daily">
                          <p className="t-sub font-semibold text-slate-700">매일 할 일 {pickedDaily.length}</p>
                          <ul className="flex flex-col gap-2">
                            {pickedDaily.map((e) => (
                              <TodoRow key={e.id} entry={e} today={today} clientName={e.clientId ? records.find((r) => r.id === e.clientId)?.companyName : undefined} onPick={() => setTodoPick(e)} />
                            ))}
                          </ul>
                        </div>
                      )}
                      {pickedTodos.length > 0 && (
                        <ul className="flex flex-col gap-2">
                          {pickedTodos.map((e, i) => (
                            <TodoRow
                              key={e.id}
                              number={i + 1}
                              entry={e}
                              today={today}
                              dragProps={{ ...dragTodo(e), 'data-todo-id': e.id } as LiHTMLAttributes<HTMLLIElement>}
                              clientName={
                                e.clientId ? records.find((r) => r.id === e.clientId)?.companyName : undefined
                              }
                              onPick={() => setTodoPick(e)}
                              movedFrom={trail[e.id]?.from}
                              docReq={docReqByTodo.get(e.id)}
                            />
                          ))}
                        </ul>
                      )}
                    </>
                  )}
                </div>

                <div className="flex flex-col gap-2">
                  <HintTip tip={hintFor('업체 일정')} label="업체 일정">
                    <h2 className="text-[1.2rem] font-bold text-slate-900">
                      업체 일정
                      {picked && <span className="ml-2 text-[0.9375rem] font-medium text-slate-500">{pickedEvents.length}건</span>}
                    </h2>
                  </HintTip>
                  {pickedEvents.length === 0 ? (
                    <p className="t-sub py-1 text-slate-500">이 날에는 업체 쪽 마감이 없습니다.</p>
                  ) : (
                    <ul className="flex flex-col gap-2">
                      {pickedEvents.map((e) => (
                        <EventRow
                          key={e.id}
                          event={e}
                          onOpen={() => navigate(`/ops/clients/${e.clientId}`)}
                          onResult={appt.enabled && e.kind === 'next' && !e.done && apptDue(e.date, e.title, today, minutesNow(nowDate())) ? () => appt.open(e.clientId) : undefined}
                          onGo={e.kind === 'next' && !e.done && (e.daysLeft ?? -1) >= 0 ? () => goOut.open(e.clientId) : undefined}
                          onTodo={() => {
                            const content = `${e.clientName} · ${e.title}`
                            const dueDate = picked ?? today
                            // D-1025 두 번 눌러도 할 일은 한 줄(아직 안 끝낸 같은 줄이 있으면 더하지 않는다)
                            if (journal.some((x) => !x.completed && x.clientId === e.clientId && x.content === content && x.dueDate === dueDate)) {
                              showToast('이미 할 일에 있어요.')
                              return
                            }
                            void mutate(() => createJournalEntry(workspaceId, userId, { entryDate: today, entryType: 'follow_up', content, clientId: e.clientId, dueDate }), '할 일로 옮겼습니다.')
                          }}
                        />
                      ))}
                    </ul>
                  )}
                </div>
              </section>
              </div>
            </>
          )}
          </div>
        </ArrangeItem>
      </ArrangeArea>
      {quick && (
        <CalendarQuickSheet
          key={`${quick.date}-${quick.tab}`}
          date={quick.date}
          initialTab={quick.tab}
          clients={activeClients}
          daysOffOn={offMap.get(quick.date) ?? []}
          offDates={offSet}
          onSaveTodos={saveQuickTodos}
          onSaveDaysOff={saveDaysOff}
          onRemoveDayOff={removeOff}
          onClose={() => setQuick(null)}
        />
      )}
      {holidayImport && <HolidayImportSheet year={holidayYear} items={missingHolidays} onSave={saveDaysOff} onClose={() => setHolidayImport(false)} />}

      {todoPick && (
        <TodoActionSheet
          entry={todoPick}
          clientName={todoPick.clientId ? clientNameOf(todoPick.clientId) : undefined}
          clients={activeClients}
          onPick={(action, edits) => void applyTodoAction(todoPick, action, edits)}
          onSave={async (patch) => {
            // D-122: 저장이 된 뒤에만 닫는다 — 실패하면 고치던 칸이 그대로
            const ok = await mutate(() => updateJournalEntry(todoPick, dailyPatch(todoPick, patch, today, nowIso())), '고쳤습니다.')
            if (ok && typeof patch.dueDate === 'string' && !touchesDaily(todoPick, patch)) recordMove(todoPick.id, todoDay(todoPick), patch.dueDate || todoDay(todoPick))
            if (ok) setTodoPick(null)
            return ok
          }}
          onOpenClient={(cid) => navigate(`/ops/clients/${cid}`)}
          onReply={
            pitchReply.canReplyTodo(todoPick)
              ? () => {
                  pitchReply.openTodo(todoPick)
                  setTodoPick(null)
                }
              : undefined
          }
          onClose={() => setTodoPick(null)}
        />
      )}
      {pitchReply.sheet}
      {appt.sheet}
      {goOut.sheet}
    </div>
  )
}

export function EventRow({
  event,
  onOpen,
  onTodo,
  onResult,
  onGo,
}: {
  event: ScheduleEvent
  onOpen: () => void
  /** D-1007 지난 · 오늘 약속이면 결과 남기기(없으면 단추를 두지 않는다) */
  onResult?: () => void
  /** D-1043 앞날 약속이면 길찾기 · 내 달력에 넣기 */
  onGo?: () => void
  /** 이 마감을 내 할 일로 옮긴다 (없으면 단추를 두지 않는다) */
  onTodo?: () => void
}) {
  const cls = SCHEDULE_KIND_CLASS[event.kind]
  return (
    <li className="flex flex-col">
      <button
        type="button"
        onClick={onOpen}
        className={`flex w-full items-start gap-3 rounded-(--radius-card) border border-slate-200 bg-white px-4 py-3 text-left hover:bg-slate-50 ${event.done ? 'opacity-60' : ''}`}
      >
        <span aria-hidden="true" className={`mt-1.5 size-2.5 shrink-0 rounded-full ${cls.dot}`} />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-[1rem] font-bold break-keep text-slate-900">{event.clientName}</span>
            <span className={`rounded-full border px-2 py-0.5 text-[0.875rem] font-medium ${cls.chip}`}>
              {SCHEDULE_KIND_LABEL[event.kind]}
            </span>
            {event.done && (
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[0.875rem] text-slate-500">
                처리됨
              </span>
            )}
          </span>
          <span className={`mt-0.5 block text-[1rem] break-keep ${event.done ? 'text-slate-500 line-through' : 'text-slate-800'}`}>
            {event.title}
          </span>
          {event.detail && <span className="block text-[0.875rem] break-keep text-slate-500">{event.detail}</span>}
        </span>
        {!event.done && event.daysLeft !== null && (
          <span
            className={`shrink-0 rounded-full border px-2 py-0.5 text-[0.875rem] font-semibold whitespace-nowrap ${
              event.daysLeft < 0
                ? 'border-danger-200 bg-danger-50 text-danger-700'
                : event.daysLeft <= 7
                  ? 'border-warning-200 bg-warning-50 text-warning-800'
                  : 'border-slate-200 bg-slate-50 text-slate-500'
            }`}
          >
            {dueText(event.daysLeft)}
          </span>
        )}
      </button>
      {/* D-122: 카드 모서리에 떠 있던 '+' 는 남은 날 배지를 가렸고 뜻도 몰랐다 — 카드 아래 글자 단추로 */}
      {(onResult || onGo || onTodo) && (
        <div className="flex flex-wrap justify-end gap-2">
        {onGo && (
          <button
            type="button"
            aria-label={`${event.clientName} ${event.title} — 길찾기 · 내 달력에 넣기`}
            onClick={onGo}
            data-testid="calendar-appt-go"
            data-guide="fn-go-out"
            className="tap t-sub -mt-px inline-flex items-center gap-1 rounded-b-(--radius-control) border border-t-0 border-slate-200 bg-slate-50 px-3 py-1.5 font-semibold text-brand-700 hover:bg-brand-50"
          >
            <CalendarPlus aria-hidden="true" className="size-4" />
            {/* 이 화면도 달력이라 '달력에 넣기' 는 헷갈린다 */}
            {goKindOf(event.title) === 'visit' ? '길찾기 · 휴대폰 달력' : '휴대폰 달력에 넣기'}
          </button>
        )}
        {onResult && (
          <button
            type="button"
            aria-label={`${event.clientName} ${event.title} — 결과 남기기`}
            onClick={onResult}
            data-testid="calendar-appt-result"
            className="tap t-sub -mt-px inline-flex items-center gap-1 rounded-b-(--radius-control) border border-t-0 border-slate-200 bg-slate-50 px-3 py-1.5 font-semibold text-brand-700 hover:bg-brand-50"
          >
            <CalendarCheck2 aria-hidden="true" className="size-4" />
            결과 남기기
          </button>
        )}
        {onTodo && (
          <button
            type="button"
            aria-label={`${event.clientName} ${event.title} — 할 일로 넣기`}
            onClick={onTodo}
            className="tap t-sub -mt-px inline-flex items-center gap-1 rounded-b-(--radius-control) border border-t-0 border-slate-200 bg-slate-50 px-3 py-1.5 font-semibold text-brand-700 hover:bg-brand-50"
          >
            <Plus aria-hidden="true" className="size-4" />
            할 일로 넣기
          </button>
        )}
        </div>
      )}
    </li>
  )
}

/**
 * 일기(할 일)를 함께 쓰므로 워크스페이스와 사용자 id 가 둘 다 필요하다.
 * 다른 화면과 같은 WorkspaceScope 를 쓴다.
 */
export function OpsCalendarPage() {
  return <WorkspaceScope>{(ctx) => <CalendarContent workspaceId={ctx.workspaceId} userId={ctx.userId} />}</WorkspaceScope>
}
