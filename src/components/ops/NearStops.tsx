/**
 * D-1121 가는 김에 들를 곳 — 약속 나서기 창 안의 한 줄. 누르면 같은 시 · 군 · 구의 고객과 들를 까닭, 여쭤볼 글.
 * 목록은 이 칸이 그려질 때 읽는다. 적는 것은 [이 날 방문으로 적기] 하나(비어 있던 '다음 약속' 칸에만 · 되돌리기).
 */
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, Copy } from 'lucide-react'
import { copyText } from '../../lib/copyText'
import { nowIso } from '../../lib/appClock'
import { particle } from '../../lib/josa'
import { errorText } from '../../lib/errorText'
import { apptPath } from '../../services/apptDue'
import { apptName } from '../../services/apptKind'
import { undoEdits } from '../../services/clientMerge'
import { withNextAction } from '../../services/clientOpsNextAction'
import { editClient, listClients } from '../../services/clientOpsService'
import { listJournal } from '../../services/journalService'
import { NEAR_NEXT, areaLabel, areaOf, nearSlotFree, nearStops, nearText, type NearStop } from '../../services/nearby'
import type { JournalEntry } from '../../types/bridge'
import type { ClientOpsRecord } from '../../types/clientOps'
import { useSenderLine } from '../layout/useCurrentUser'
import { Button } from '../ui/Button'
import { useToast } from '../ui/toastContext'
import { SmsButton } from './SmsButton'
import { CallButton } from './opsControls'

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`
const more = 'tap t-sub inline-flex min-h-10 items-center gap-1 self-start font-semibold text-slate-700 hover:underline'

export function NearStops({ workspaceId, place, clientId, day, today, readOnly = false, onSaved }: { workspaceId: string | null; /** 지금 만나러 가는 곳 */ place: string; clientId: string; day: string; today: string; /** 팀장 화면을 볼 때 — 적지 않는다 */ readOnly?: boolean; onSaved: (saved: ClientOpsRecord) => void }) {
  const { showToast } = useToast()
  const sender = useSenderLine()
  const [clients, setClients] = useState<readonly ClientOpsRecord[] | null>(null)
  const [entries, setEntries] = useState<readonly JournalEntry[] | null>(null)
  const [read, setRead] = useState<'loading' | 'ok' | 'noJournal' | 'failed'>('loading')
  const [open, setOpen] = useState(false)
  const [around, setAround] = useState(false)
  const [picked, setPicked] = useState('')
  const [busy, setBusy] = useState(false)
  const area = useMemo(() => areaOf(place), [place])

  useEffect(() => {
    if (!area) return
    let alive = true
    void (async () => {
      try {
        const list = await listClients(workspaceId)
        const js = await listJournal(workspaceId).catch(() => null)
        if (!alive) return
        setClients(list)
        setEntries(js)
        setRead(js ? 'ok' : 'noJournal')
      } catch {
        if (alive) setRead('failed')
      }
    })()
    return () => {
      alive = false
    }
  }, [workspaceId, area])

  const list = useMemo(() => (clients && area ? nearStops(clients, area, day, today, entries, [clientId]) : null), [clients, entries, area, day, today, clientId])
  if (!area || read === 'loading') return null
  if (read === 'failed') return <p className="t-sub break-keep text-slate-600">고객 목록을 못 읽어, 근처에 들를 곳은 보지 못했어요.</p>
  const n = list ? list.here.length + list.around.length : 0
  if (!list || !n) return null

  const put = async (stop: NearStop) => {
    if (busy) return
    setBusy(true)
    try {
      let before: ClientOpsRecord | null = null
      const saved = await editClient(workspaceId, stop.record.id, (fresh) => {
        before = null
        if (!nearSlotFree(fresh)) return null
        before = fresh
        return withNextAction(fresh, NEAR_NEXT, day, { at: nowIso() })
      })
      const was = before as ClientOpsRecord | null
      const show = (r: ClientOpsRecord) => {
        setClients((cs) => cs?.map((c) => (c.id === r.id ? r : c)) ?? cs)
        onSaved(r)
      }
      show(saved)
      if (!was) {
        showToast(`${stop.record.companyName} — 그사이 다음 할 일이 적혀 있어 그대로 두었어요`)
        return
      }
      showToast(`${stop.record.companyName} — ${md(day)} 방문으로 적었어요. 시간은 답을 듣고 정해 주세요`, {
        label: '되돌리기',
        onClick: () => {
          void editClient(workspaceId, saved.id, (now) => undoEdits(was, saved, now))
            .then((r) => {
              show(r)
              showToast('되돌렸어요')
            })
            .catch((cause: unknown) => showToast(errorText(cause, '되돌리지 못했어요 — 다시 눌러 주세요')))
        },
      })
    } catch (cause) {
      showToast(errorText(cause, '저장하지 못했어요 — 다시 눌러 주세요'))
    } finally {
      setBusy(false)
    }
  }

  const row = (s: NearStop) => {
    const r = s.record
    const on = picked === r.id
    const text = nearText(s, area, day, today, sender)
    const free = nearSlotFree(r)
    return (
      <li key={r.id} className="flex flex-col gap-1 py-3 first:pt-1" data-testid="near-row" data-level={s.level}>
        <p className="t-card break-keep text-slate-900 [overflow-wrap:anywhere]">
          {r.companyName} <span className="t-sub font-normal text-slate-600">{areaLabel(s.area)}</span>
        </p>
        {s.whys.map((w) => (
          <p key={w.why} className="t-sub break-keep text-slate-700 [overflow-wrap:anywhere]">
            {w.text}
          </p>
        ))}
        <div className="flex flex-wrap items-center gap-x-3">
          <button type="button" aria-expanded={on} onClick={() => setPicked(on ? '' : r.id)} className={more} data-testid="near-ask">
            들러도 될지 여쭤보기 <ChevronDown aria-hidden="true" className={`size-4 ${on ? 'rotate-180' : ''}`} />
          </button>
          <Link to={`/ops/clients/${encodeURIComponent(r.id)}`} className={more}>
            업체 열기
          </Link>
        </div>
        {on && (
          <div className="flex flex-col gap-2 rounded-(--radius-control) border border-slate-200 p-3">
            <p className="t-body break-keep whitespace-pre-wrap text-slate-900 [overflow-wrap:anywhere]" data-testid="near-text">
              {text}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <CallButton phone={r.contactPhone} name={r.companyName} clientId={r.id} />
              <SmsButton phone={r.contactPhone} text={text} name={r.companyName} testId="near-sms" />
              <Button variant="secondary" data-testid="near-copy" onClick={() => void copyText(text).then((ok) => showToast(ok ? '복사했어요 — 카톡이나 문자에 붙여 보내세요' : '복사하지 못했어요 — 글을 길게 눌러 복사해 주세요'))}>
                <Copy aria-hidden="true" className="size-4" /> 복사
              </Button>
            </div>
            {s.soonOn ? (
              <Link to={apptPath(r.id, 'moved', { date: day })} className={more} data-testid="near-move">
                그러자고 하시면 — {md(s.soonOn)} 약속을 {md(day)}로 옮기기
              </Link>
            ) : free && !readOnly ? (
              <button type="button" disabled={busy} onClick={() => void put(s)} className={more} data-testid="near-put">
                그러자고 하시면 — {md(day)} 방문으로 적기
              </button>
            ) : (
              !free && <p className="t-sub break-keep text-slate-600">다음 할 일에 '{apptName(r.nextAction)}'{particle(apptName(r.nextAction), '이/가')} 적혀 있어요 — 바꾸려면 업체 화면에서 고쳐 주세요.</p>
            )}
          </div>
        )}
      </li>
    )
  }

  return (
    <section aria-label="가는 김에 들를 곳" className="flex flex-col" data-testid="near">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} data-testid="near-open" className="tap t-body flex min-h-11 items-center justify-between gap-2 rounded-(--radius-control) border border-slate-300 bg-white px-4 text-left font-semibold text-slate-800 hover:border-brand-400">
        <span className="min-w-0 break-keep">가는 김에 들를 곳 {n}곳</span>
        <ChevronDown aria-hidden="true" className={`size-4 shrink-0 text-slate-500 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="flex flex-col pt-2">
          {list.here.length > 0 && <ul className="flex flex-col divide-y divide-slate-100">{list.here.map(row)}</ul>}
          {list.around.length > 0 && (
            <>
              {list.here.length > 0 && !around ? (
                <button type="button" onClick={() => setAround(true)} className={more} data-testid="near-around">
                  {areaLabel({ ...area, gu: '' })} 다른 곳 {list.around.length}곳 더 보기
                </button>
              ) : (
                <ul className="flex flex-col divide-y divide-slate-100">{list.around.map(row)}</ul>
              )}
            </>
          )}
          <p className="t-meta break-keep text-slate-600">
            {read === 'noJournal' ? '업무 일기를 못 읽어 안부 · 다시 연락할 곳은 빼고 봤어요. ' : ''}
            {list.blind > 0 ? `주소에서 시 · 군 · 구를 못 읽어 보지 못한 곳이 ${list.blind}곳 있어요.` : '업체 기록의 주소로 찾았어요.'}
          </p>
        </div>
      )}
    </section>
  )
}
