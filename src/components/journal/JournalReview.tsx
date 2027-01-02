/**
 * D-1072 주간 돌아보기 맨 위 — 한 일을 세고, '이야기했는데 다음이 비어 있는 곳' 을 그 자리에서 잡는다.
 *
 * 예전에는 [AI로 돌아보기] 가 눌러도 '준비 중' 이었고, 월요일에 열면 이번 주가 비어 지난주를 볼 길이 없었다.
 * 셈은 services/journalReview(규칙) · 저장은 다음 약속 칸과 같은 withNextAction — 새 칸 · 새 표 0.
 * 글로 정리하는 것만 AI(두 번 눌러 확인) — 기록에 든 사람 이름 · 전화는 가려서 보낸다(이번 주 한 일 묻기와 같은 weekSection).
 */
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarCheck2, Copy, Sparkles } from 'lucide-react'
import { Button } from '../ui/Button'
import { useToast } from '../ui/toastContext'
import { AiConfirm } from '../ai/AiConfirm'
import { NextStepFields } from '../ops/NextStepEditor'
import { assistOn, useAiAssistAccess } from '../../auth/ownerAiAccess'
import { copyText } from '../../lib/copyText'
import { josa } from '../../lib/josa'
import { nowIso } from '../../lib/appClock'
import { addDaysLocal, friendlyDate, joinNextTime, nextSuggestions, splitNextTime, withNextAction } from '../../services/clientOpsNextAction'
import { suggestsFirstMeeting } from '../../services/apptKind'
import { editClient } from '../../services/clientOpsService'
import { journalReview, reviewPeriod, withNoNext, type ReviewLoose, type ReviewWeek } from '../../services/journalReview'
import { answerText } from '../../services/aiAssist/answerText'
import type { AssistRun } from '../../services/aiAssist/client'
import type { ClientOpsRecord } from '../../types/clientOps'
import type { JournalEntry } from '../../types/bridge'

const FIRST = 5
const md = (ymd: string) => (ymd ? `${Number(ymd.slice(5, 7))}/${Number(ymd.slice(8, 10))}` : '')

function LooseRow({ x, today, workspaceId, onSaved }: { x: ReviewLoose; today: string; workspaceId: string | null; onSaved: (r: ClientOpsRecord) => void }) {
  const { showToast } = useToast()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const first = nextSuggestions(x.record)[0] ?? '안부 전화'
  const [text, setText] = useState(first)
  const [time, setTime] = useState('')
  const [date, setDate] = useState(() => addDaysLocal(today, 3))
  const save = async (edit: (fresh: ClientOpsRecord) => ClientOpsRecord | null, done: () => string) => {
    if (busy) return
    setBusy(true)
    try {
      onSaved(await editClient(workspaceId, x.record.id, edit))
      showToast(done())
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : '저장하지 못했습니다. 다시 눌러 주세요.')
      setBusy(false)
    }
  }
  const put = async () => {
    const what = joinNextTime(text, time)
    // 그 사이 다른 창 · 다른 기기에서 다음 약속을 잡았으면 덮지 않는다
    let had = ''
    await save(
      (fresh) => {
        if (fresh.nextAction.trim() || fresh.nextActionDueDate) {
          had = fresh.nextAction || '다음 약속'
          return null
        }
        return withNextAction(fresh, what, date, { moveToM1: suggestsFirstMeeting(fresh, splitNextTime(what).base, date), at: nowIso() })
      },
      () => (had ? `이미 '${had}' 약속이 잡혀 있어 그대로 두었어요` : `${x.record.companyName} — ${friendlyDate(date)}${time ? ` ${time}` : ''} '${text.trim()}' 잡았어요`),
    )
  }
  return (
    <li className="flex flex-col gap-2 px-3 py-2.5" data-testid="review-loose" data-client={x.record.id}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <div className="min-w-0 flex-1 basis-36">
          <Link to={`/ops/clients/${encodeURIComponent(x.record.id)}`} className="t-body block truncate font-semibold text-slate-900 hover:underline">
            {x.record.companyName}
          </Link>
          <p className="t-sub truncate text-slate-600">
            {md(x.date)} · {x.line}
          </p>
        </div>
        {!open && (
          <Button size="sm" variant="secondary" onClick={() => setOpen(true)} data-testid="review-loose-open" data-guide="fn-journal-review">
            다음 잡기
          </Button>
        )}
      </div>
      {open && (
        <div className="flex flex-col gap-3" data-testid="review-loose-form">
          <NextStepFields record={x.record} today={today} text={text} time={time} date={date} onText={setText} onTime={setTime} onDate={setDate} />
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" onClick={() => void put()} disabled={busy || !text.trim() || !date} data-testid="review-loose-save">
              {busy ? '저장 중…' : '잡기'}
            </Button>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>
              취소
            </Button>
            <Link to={`/ops/clients/${encodeURIComponent(x.record.id)}?slots=1`} className="tap t-sub inline-flex min-h-10 items-center px-2 font-semibold text-brand-700 hover:underline" data-testid="review-loose-ask" data-guide="fn-ask-slots">
              만날 날 여쭙기
            </Link>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => void save((fresh) => withNoNext(fresh, today, nowIso()), () => `${josa(x.record.companyName, '은/는')} 이번 달에 다시 묻지 않을게요`)}
              data-testid="review-loose-skip"
            >
              안 잡아도 돼요
            </Button>
          </div>
        </div>
      )}
    </li>
  )
}

export function JournalReview({
  entries,
  clients,
  today,
  week,
  onWeek,
  workspaceId,
  onSaved,
}: {
  entries: readonly JournalEntry[]
  clients: readonly ClientOpsRecord[]
  today: string
  week: ReviewWeek
  onWeek: (w: ReviewWeek) => void
  workspaceId: string | null
  onSaved: (r: ClientOpsRecord) => void
}) {
  const { showToast } = useToast()
  const aiOk = assistOn(useAiAssistAccess())
  const [all, setAll] = useState(false)
  const [ai, setAi] = useState<{ week: ReviewWeek; busy: boolean; error: string; run: AssistRun | null } | null>(null)
  const period = useMemo(() => reviewPeriod(week, today), [week, today])
  const r = useMemo(() => journalReview(entries, clients, today, period), [entries, clients, today, period])
  const shown = all ? r.loose : r.loose.slice(0, FIRST)
  const counts = [r.talked.length ? `이야기한 업체 ${r.talked.length}곳` : '', r.done ? `끝낸 할 일 ${r.done}개` : '', r.notes ? `기록 ${r.notes}건` : ''].filter(Boolean)
  const mine = ai && ai.week === week ? ai : null

  const runAi = async () => {
    if (ai?.busy) return
    setAi({ week, busy: true, error: '', run: null })
    try {
      const [{ callAssist }, { newRequestId, readChoice }, { reviewContext, REVIEW_ASK }] = await Promise.all([
        import('../../services/aiAssist/client'),
        import('../../services/aiAssist/store'),
        import('../../services/journalReviewAi'),
      ])
      const run = await callAssist({ requestId: newRequestId(), assistId: 'calendar.ask', page: 'calendar', choice: readChoice(), context: reviewContext(entries, clients, today, r), ask: REVIEW_ASK })
      setAi({ week, busy: false, error: '', run })
    } catch (e) {
      setAi({ week, busy: false, error: e instanceof Error && e.message ? e.message : '다시 눌러 주세요.', run: null })
    }
  }
  const answer = mine?.run?.structured ?? null
  const copyable = mine?.run ? answerText(mine.run.structured, mine.run.raw) : ''

  return (
    <section aria-label="주간 돌아보기" className="flex flex-col gap-3 rounded-(--radius-panel) border border-slate-200 bg-white p-4" data-testid="journal-review" data-week={week}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 className="t-section min-w-0 flex-1 basis-40 text-slate-900">
          {period.label} <span className="t-sub font-normal text-slate-500">{md(period.from)} ~ {md(period.to)}</span>
        </h2>
        <div role="group" aria-label="어느 주" className="inline-flex gap-1 rounded-(--radius-control) bg-slate-100 p-1">
          {(['last', 'this'] as const).map((w) => (
            <button
              key={w}
              type="button"
              aria-pressed={week === w}
              onClick={() => onWeek(w)}
              data-testid={`review-week-${w}`}
              className={`tap min-h-10 rounded-[8px] px-3 text-[0.875rem] font-semibold ${week === w ? 'bg-white text-slate-900 shadow-(--shadow-card)' : 'text-slate-600 hover:text-slate-900'}`}
            >
              {w === 'last' ? '지난주' : '이번 주'}
            </button>
          ))}
        </div>
      </div>
      <p className="t-body text-slate-700" data-testid="review-counts">
        {counts.length ? counts.join(' · ') : '아직 적은 기록이 없어요.'}
      </p>

      {r.loose.length > 0 ? (
        <div className="flex flex-col gap-2" data-testid="review-loose-list">
          <p className="t-body font-semibold text-slate-900">이야기했는데 다음이 비어 있는 곳 {r.loose.length}</p>
          <ul className="flex flex-col divide-y divide-slate-100 rounded-(--radius-control) border border-slate-200">
            {shown.map((x) => (
              <LooseRow key={x.record.id} x={x} today={today} workspaceId={workspaceId} onSaved={onSaved} />
            ))}
          </ul>
          {r.loose.length > shown.length && (
            <Button size="sm" variant="secondary" onClick={() => setAll(true)} className="self-start">
              {r.loose.length - shown.length}곳 더 보기
            </Button>
          )}
        </div>
      ) : (
        r.talked.length > 0 && (
          <p className="t-body flex items-center gap-1.5 text-slate-700" data-testid="review-loose-none">
            <CalendarCheck2 aria-hidden="true" className="size-5 shrink-0 text-success-600" />
            이야기한 곳은 모두 다음이 정해져 있어요.
          </p>
        )
      )}

      {aiOk && (r.notes > 0 || r.done > 0) && (
        <div className="flex flex-col gap-2">
          {!answer && !mine?.run && (
            <div className="flex flex-wrap items-center gap-2">
              <AiConfirm>
                <button
                  type="button"
                  onClick={() => void runAi()}
                  disabled={!!mine?.busy}
                  data-testid="review-ai"
                  className="tap t-sub inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-(--radius-control) border border-violet-200 bg-white px-3 font-semibold text-violet-700 hover:bg-violet-50 disabled:opacity-60"
                >
                  <Sparkles aria-hidden="true" className="size-4" />
                  {mine?.busy ? 'AI가 정리하는 중…' : 'AI로 정리하기'}
                </button>
              </AiConfirm>
              {mine?.error && (
                <p role="alert" className="t-sub text-danger-700" data-testid="review-ai-error">
                  {mine.error}
                </p>
              )}
            </div>
          )}
          {(answer || mine?.run) && (
            <div className="flex flex-col gap-2 rounded-(--radius-control) border border-slate-200 p-3" data-testid="review-ai-answer">
              <p className="t-sub flex items-center gap-1.5 font-semibold text-violet-700">
                <Sparkles aria-hidden="true" className="size-4" /> AI가 정리한 글
              </p>
              {answer ? (
                <>
                  <p className="t-body break-keep text-slate-900">{answer.headline}</p>
                  <ul className="flex flex-col gap-1.5">
                    {answer.items.map((x, i) => (
                      <li key={i} className="t-body break-keep text-slate-800">
                        <b className="font-semibold">{x.title}</b>
                        {x.detail || x.body ? ` — ${x.detail || x.body}` : ''}
                      </li>
                    ))}
                  </ul>
                  {(answer.next ?? []).length > 0 && (
                    <ul aria-label="먼저 할 일" className="flex flex-col gap-1.5">
                      <li className="t-sub font-semibold text-slate-600">먼저 할 일</li>
                      {(answer.next ?? []).map((n, i) => (
                        <li key={i} className="t-body break-keep text-slate-800">
                          · {n}
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              ) : (
                <p className="t-body whitespace-pre-wrap text-slate-800">{mine?.run?.raw}</p>
              )}
              <Button
                size="sm"
                variant="secondary"
                className="self-start"
                onClick={() => void copyText(copyable).then((ok) => showToast(ok ? '복사했어요.' : '복사하지 못했어요 — 글을 길게 눌러 복사해 주세요.'))}
                data-testid="review-ai-copy"
              >
                <Copy aria-hidden="true" className="size-4" /> 복사
              </Button>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
