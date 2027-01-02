/**
 * 다음 약속 고치기 (D-120) — "다음에 무엇을, 언제".
 *
 * 누르면 그 자리에서 펼쳐진다: 무엇을(자주 쓰는 말 눌러 채우기) · 언제(오늘 · 내일 · 3일 뒤 · 1주 뒤 · 달력).
 * 50~60대도 쓰기 쉽게 — 큰 글씨 · 누르기 쉬운 단추 · 날짜는 '9월 29일(화) · 3일 뒤' 처럼 사람 말로.
 * 적은 날짜는 일정(달력) · 오늘 화면에 뜬다.
 */
import { useState } from 'react'
import { CalendarClock, Pencil } from 'lucide-react'
import { Button } from '../ui/Button'
import {
  NEXT_QUICK_DAYS,
  NEXT_TIME_OPTIONS,
  addDaysLocal,
  joinNextTime,
  splitNextTime,
  friendlyDate,
  nextSuggestions,
  relativeDay,
  withNextAction,
} from '../../services/clientOpsNextAction'
import { isMeetingAppt, suggestsFirstMeeting } from '../../services/apptKind'
import { calStale, goKindOf, hasAhead } from '../../services/goOut'
import { minutesNow } from '../../services/apptDue'
import { nowDate } from '../../lib/appClock'
import type { ClientOpsRecord } from '../../types/clientOps'

const inputClass = 'mt-1 w-full rounded-(--radius-control) border border-slate-300 bg-white px-3 py-2.5 text-[1rem] text-slate-900 focus:border-brand-500 focus:outline-none'

/** 무엇을 · 언제 · 몇 시에 — 다음 약속 고치기와 약속 결과 창(ApptResultSheet)이 같은 칸을 쓴다 */
export function NextStepFields({
  record,
  today,
  text,
  time,
  date,
  onText,
  onTime,
  onDate,
}: {
  record: ClientOpsRecord
  today: string
  text: string
  time: string
  date: string
  onText: (v: string) => void
  onTime: (v: string) => void
  onDate: (v: string) => void
}) {
  return (
    <>
      <label className="block text-[0.9375rem] font-medium text-slate-700">
        무엇을
        <input value={text} onChange={(e) => onText(e.target.value)} placeholder="예) 1차 미팅, 자료 받기, 견적 회신 확인" className={inputClass} />
      </label>
      <div className="flex flex-wrap gap-2" aria-label="자주 쓰는 말">
        {nextSuggestions(record).map((s) => (
          <button key={s} type="button" onClick={() => onText(s)} className="tap rounded-full border border-slate-300 bg-white px-3.5 py-1.5 text-[0.9375rem] font-medium text-slate-700 hover:border-brand-400 hover:text-brand-700">
            {s}
          </button>
        ))}
      </div>
      <label className="block text-[0.9375rem] font-medium text-slate-700">
        언제
        <input type="date" value={date} onChange={(e) => onDate(e.target.value)} aria-label="날짜" className={inputClass} />
      </label>
      <div className="flex flex-wrap gap-2" aria-label="날짜 빨리 고르기">
        {NEXT_QUICK_DAYS.map((q) => {
          const v = addDaysLocal(today, q.days)
          const on = date === v
          return (
            <button
              key={q.label}
              type="button"
              aria-pressed={on}
              onClick={() => onDate(v)}
              className={`tap rounded-full border px-3.5 py-1.5 text-[0.9375rem] font-medium ${on ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-brand-400'}`}
            >
              {q.label}
            </button>
          )
        })}
      </div>
      {/* D-651 몇 시에 — 미팅 메모가 '오후 2시' 까지 알아듣는데 손으로 적을 칸이 없었다(고르지 않아도 된다) */}
      <label className="block text-[0.9375rem] font-medium text-slate-700">
        몇 시에 <span className="font-normal text-slate-500">(안 골라도 돼요)</span>
        <select value={time} onChange={(e) => onTime(e.target.value)} aria-label="시각" data-testid="next-step-time" className={inputClass}>
          <option value="">시각 안 정함</option>
          {/* 예전에 적은 시각이 목록에 없으면(예: 오후 2시 10분) 그대로 남긴다 */}
          {time && !NEXT_TIME_OPTIONS.includes(time) && <option value={time}>{time}</option>}
          {NEXT_TIME_OPTIONS.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </label>
      {date && <p className="t-sub text-slate-600">→ {friendlyDate(date)}{time ? ` ${time}` : ''} · {relativeDay(date, today)}</p>}
    </>
  )
}

export function NextStepEditor({
  record,
  today,
  onSave,
  label = '다음 약속',
  hideLabel = false,
  onResult,
  onGo,
  onPrep,
  onAskDays,
  asked,
}: {
  record: ClientOpsRecord
  today: string
  /** 저장 — 됐으면 true 를 돌려주면 펼친 칸을 닫는다 */
  onSave: (next: ClientOpsRecord, msg: string) => void | boolean | Promise<void | boolean>
  label?: string,
  /** D-126: 바깥 카드가 이미 '다음 약속' 이라고 말할 때 — 같은 말을 두 번 쓰지 않는다 */
  hideLabel?: boolean
  /** D-1007 지난 · 오늘 약속이면 결과 남기기(없으면 단추를 두지 않는다) */
  onResult?: () => void
  /** D-1043 나서기 전 — 길찾기 · 내 달력에 넣기(앞날 약속일 때만 그린다) */
  onGo?: () => void
  /** D-1112 만나는 약속이 앞에 있으면 미팅 준비로(없으면 단추를 두지 않는다) */
  onPrep?: () => void
  /** D-1138 만날 날 여쭙기 — 날이 안 정해졌을 때 · 여쭙고 기다리는 중일 때 */
  onAskDays?: () => void
  /** 여쭙고 답을 기다리는 중 — '1/5에 여쭸어요 · 2일째' */
  asked?: string
}) {
  const [open, setOpen] = useState(false)
  // D-651 '몇 시에' — 글 뒤의 ' · 오후 2시' 를 떼어 칸에 넣고, 저장할 때 다시 붙인다(저장 모양 그대로)
  const [text, setText] = useState(() => splitNextTime(record.nextAction).base)
  const [time, setTime] = useState(() => splitNextTime(record.nextAction).time)
  const [date, setDate] = useState(record.nextActionDueDate)
  const [move, setMove] = useState(true)
  const [busy, setBusy] = useState(false)

  const start = () => {
    const parts = splitNextTime(record.nextAction)
    setText(parts.base)
    setTime(parts.time)
    setDate(record.nextActionDueDate)
    setMove(true)
    setOpen(true)
  }
  const save = async (t: string, d: string) => {
    setBusy(true)
    const firstMeeting = suggestsFirstMeeting(record, t, d)
    const next = withNextAction(record, t, d, { moveToM1: firstMeeting && move })
    const msg = t || d ? `다음 약속을 적었습니다${d ? ` — ${friendlyDate(d)}` : ''}${firstMeeting && move ? ' · 1차 미팅 예정으로 옮김' : ''}.` : '다음 약속을 비웠습니다.'
    const ok = await onSave(next, msg)
    setBusy(false)
    if (ok !== false) setOpen(false)
  }

  const rel = record.nextActionDueDate ? relativeDay(record.nextActionDueDate, today) : ''
  const overdue = rel.endsWith('지남')
  const ahead = !!onGo && hasAhead(record, today)
  // 약속을 비웠을 때도 — 달력에는 예전 약속이 남아 휴대폰이 울린다
  const stale = onGo ? calStale(record, today, minutesNow(nowDate())) : ''

  if (!open) {
    return (
      <div data-testid="next-step" className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <CalendarClock aria-hidden="true" className={`size-5 shrink-0 ${overdue ? 'text-danger-600' : 'text-brand-600'}`} />
        {!hideLabel && <span className="t-sub font-semibold text-slate-600">{label}</span>}
        <span className="t-body min-w-0 flex-[1_1_14rem] break-keep text-slate-900">
          {record.nextAction || record.nextActionDueDate ? (
            <>
              <strong className="font-semibold">{record.nextAction || '할 일'}</strong>
              {record.nextActionDueDate && (
                <span className={overdue ? 'font-semibold text-danger-700' : 'text-slate-700'}>
                  {' '}
                  · {friendlyDate(record.nextActionDueDate)} · {rel}
                </span>
              )}
            </>
          ) : (
            <span className="text-slate-500">아직 정하지 않았습니다</span>
          )}
          {asked && (
            <span className="t-sub block text-slate-600" data-testid="next-step-asked">
              {asked}
            </span>
          )}
          {stale && (
            <span className="t-sub block text-danger-700" data-testid="next-step-stale">
              달력에는 {stale}로 남아 있을 수 있어요
            </span>
          )}
        </span>
        {onResult && (
          <Button size="sm" variant="primary" onClick={onResult} data-testid="next-step-result" data-guide="fn-appt-result">
            결과 남기기
          </Button>
        )}
        {onPrep && hasAhead(record, today) && isMeetingAppt(record.nextAction) && (
          <Button size="sm" variant="secondary" onClick={onPrep} data-testid="next-step-prep" data-guide="fn-care-meeting">
            미팅 준비
          </Button>
        )}
        {ahead && (
          <Button size="sm" variant="secondary" onClick={onGo} data-testid="next-step-go" data-guide="fn-go-out">
            {goKindOf(record.nextAction) === 'visit' ? '길찾기 · 달력' : '달력에 넣기'}
          </Button>
        )}
        {onAskDays && (asked || !record.nextActionDueDate) && (
          <Button size="sm" variant={asked ? 'primary' : 'secondary'} onClick={onAskDays} data-testid="next-step-ask" data-guide="fn-ask-slots">
            {asked ? '고르신 날 적기' : '만날 날 여쭙기'}
          </Button>
        )}
        <Button size="sm" variant="secondary" onClick={start} data-testid="next-step-edit">
          <Pencil aria-hidden="true" className="size-4" />
          {record.nextAction || record.nextActionDueDate ? '고치기' : '정하기'}
        </Button>
      </div>
    )
  }

  const firstMeeting = suggestsFirstMeeting(record, text, date)
  return (
    <div data-testid="next-step" data-open="1" className="flex flex-col gap-3 rounded-(--radius-control) border border-slate-200 bg-white p-3.5">
      <p className="t-sub inline-flex items-center gap-2 font-semibold text-slate-800">
        <CalendarClock aria-hidden="true" className="size-5 text-brand-600" />
        {label} 정하기
      </p>
      <NextStepFields record={record} today={today} text={text} time={time} date={date} onText={setText} onTime={setTime} onDate={setDate} />
      {firstMeeting && (
        <label className="t-sub flex items-center gap-2 text-slate-700">
          <input type="checkbox" checked={move} onChange={(e) => setMove(e.target.checked)} className="size-5 shrink-0 accent-brand-600" />
          <span className="min-w-0 break-keep">
            영업 단계를 <strong className="font-semibold">1차 미팅 예정</strong>으로 옮기기
          </span>
        </label>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" onClick={() => void save(joinNextTime(text, time), date)} disabled={busy} data-testid="next-step-save">
          {busy ? '저장 중…' : '저장'}
        </Button>
        <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>
          취소
        </Button>
        {(record.nextAction || record.nextActionDueDate) && (
          <Button variant="ghost" onClick={() => void save('', '')} disabled={busy}>
            비우기
          </Button>
        )}
      </div>
    </div>
  )
}
