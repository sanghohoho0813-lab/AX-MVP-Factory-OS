/**
 * D-1052 업무 하는 순서 — 업무 카드를 펼쳤을 때.
 *
 *  - 순서가 없으면 [하는 순서 적기] 한 줄 → 창: 지난번 이 업무를 한 고객의 순서(없으면 보통 순서)가 이미 적혀 있다 → 고쳐서 넣기.
 *  - 순서가 있으면 '다음에 할 일' 칸 대신 걸음 목록 — 끝낸 걸음은 누르면 끝낸 날이 남고, 다음 걸음이 저절로 '다음 할 일'.
 *  - 걸음마다 언제까지(적은 것만) → 일정 · 오늘에 뜬다. 모두 끝내면 업무를 완료로 바꿀지 묻는다.
 */
import { useEffect, useState } from 'react'
import { Check, ListChecks, Pencil } from 'lucide-react'
import type { ClientOpsRecord, ServiceKey } from '../../types/clientOps'
import { serviceStateOf } from '../../types/clientOps'
import { isServiceOpen } from '../../content/clientOpsCatalog'
import { listClients } from '../../services/clientOpsService'
import { STEP_MAX, lastSteps, nextOf, starterSteps, stepCount, stepLines, stepsFromText, withStepDone, withStepDue, withSteps } from '../../services/workSteps'
import { keepDraft, keptDraft, forgetDraft } from '../../lib/useSessionDraft'
import { josa } from '../../lib/josa'
import { Button } from '../ui/Button'
import { BottomSheet } from '../ui/primitives'
import { DueDateField } from './opsControls'

const md = (iso: string) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`
type Save = (next: ClientOpsRecord) => Promise<boolean>

/** 걸음 목록(순서가 있을 때) */
export function WorkStepList({ record, serviceKey, name, today, onSave, onFinish }: { record: ClientOpsRecord; serviceKey: ServiceKey; name: string; today: string; onSave: Save; onFinish: () => void }) {
  const state = serviceStateOf(record.services, serviceKey)
  const steps = state.steps ?? []
  const count = stepCount(state)
  const next = nextOf(steps)
  const [dateFor, setDateFor] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  if (!count) return null
  return (
    <section aria-label={`${name} 하는 순서`} data-testid="work-steps" className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[0.875rem] font-medium text-slate-600" data-testid="work-steps-count">
          하는 순서 · {count.all}개 중 {count.done}개 끝
        </p>
        <button type="button" onClick={() => setEditing(true)} data-guide="fn-work-steps" data-testid="work-steps-edit" className="tap t-sub inline-flex min-h-10 items-center gap-1 rounded-(--radius-control) px-2 font-medium text-slate-600 hover:bg-slate-50">
          <Pencil aria-hidden="true" className="size-3.5" />
          고치기
        </button>
      </div>
      <ul className="flex flex-col divide-y divide-slate-100 rounded-(--radius-control) border border-slate-200">
        {steps.map((s) => {
          const isNext = s.id === next?.id
          const late = !s.doneOn && !!s.due && s.due < today
          return (
            <li key={s.id} data-testid="work-step" className="px-1.5 py-0.5">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={!!s.doneOn}
                  onClick={() => void onSave(withStepDone(record, serviceKey, s.id, s.doneOn ? null : today, name))}
                  data-testid="work-step-done"
                  className="tap flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-(--radius-control) px-1.5 text-left hover:bg-slate-50"
                >
                  <span aria-hidden="true" className={`flex size-5 shrink-0 items-center justify-center rounded-full border ${s.doneOn ? 'border-success-600 bg-success-600 text-white' : 'border-slate-300 bg-white'}`}>
                    {s.doneOn && <Check className="size-3.5" />}
                  </span>
                  <span className={`t-body min-w-0 break-keep [overflow-wrap:anywhere] ${s.doneOn ? 'text-slate-500' : isNext ? 'font-semibold text-slate-900' : 'text-slate-700'}`}>{s.text}</span>
                </button>
                {s.doneOn ? (
                  <span className="t-sub shrink-0 px-2 text-slate-500">{md(s.doneOn)} 끝</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setDateFor((v) => (v === s.id ? null : s.id))}
                    aria-expanded={dateFor === s.id}
                    aria-label={`${s.text} 언제까지`}
                    data-testid="work-step-due-open"
                    className={`tap t-sub min-h-10 shrink-0 rounded-(--radius-control) px-2 font-medium hover:bg-slate-50 ${late ? 'text-danger-700' : s.due ? 'text-slate-700' : 'text-slate-500'}`}
                  >
                    {s.due ? `${md(s.due)}까지` : '언제까지'}
                  </button>
                )}
              </div>
              {dateFor === s.id && !s.doneOn && (
                <div className="px-1.5 pt-1 pb-2.5" data-testid="work-step-due">
                  <DueDateField label="언제까지 — 일정과 오늘 화면에 떠요" ariaLabel={`${s.text} 기한`} value={s.due ?? ''} today={today} clearLabel="날짜 지우기" onChange={(v) => void onSave(withStepDue(record, serviceKey, s.id, v))} />
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {!next && isServiceOpen(state.status) && (
        <div className="mt-1 flex flex-wrap items-center gap-2" data-testid="work-steps-all">
          <p className="t-sub break-keep text-slate-700">적어 둔 순서를 모두 끝냈어요.</p>
          <Button size="sm" onClick={onFinish} data-testid="work-steps-finish">
            업무 완료로 바꾸기
          </Button>
        </div>
      )}
      {editing && <WorkStepsSheet record={record} serviceKey={serviceKey} name={name} onSave={onSave} onClose={() => setEditing(false)} />}
    </section>
  )
}

/** 순서가 없을 때 — 한 줄 단추 */
export function WorkStepsStart({ record, serviceKey, name, onSave }: { record: ClientOpsRecord; serviceKey: ServiceKey; name: string; onSave: Save }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} data-guide="fn-work-steps" data-testid="work-steps-start" className="tap t-sub inline-flex min-h-10 items-center gap-1.5 self-start text-left font-semibold break-keep text-brand-700 hover:underline">
        <ListChecks aria-hidden="true" className="size-4 shrink-0" />
        하는 순서 적기 — 다음 고객에게도 그대로 써요
      </button>
      {open && <WorkStepsSheet record={record} serviceKey={serviceKey} name={name} onSave={onSave} onClose={() => setOpen(false)} />}
    </>
  )
}

type From = 'last' | 'usual' | 'mine'

/** 적기 · 고치기 창 — 한 줄에 한 걸음 */
export function WorkStepsSheet({ record, serviceKey, name, onSave, onClose }: { record: ClientOpsRecord; serviceKey: ServiceKey; name: string; onSave: Save; onClose: () => void }) {
  const state = serviceStateOf(record.services, serviceKey)
  const prev = state.steps ?? []
  const draftKey = `axmvp.draft.steps.${record.id}.${serviceKey}`
  // 닫았다 다시 열어도 적던 글 그대로(저장하면 지운다)
  const [kept] = useState(() => keptDraft<{ text?: string }>(draftKey)?.text ?? '')
  const [text, setTextRaw] = useState(() => kept || prev.map((s) => s.text).join('\n'))
  const [from, setFrom] = useState<From>(kept || prev.length ? 'mine' : 'usual')
  const [last, setLast] = useState<ReturnType<typeof lastSteps>>(null)
  const [ready, setReady] = useState(!!kept || prev.length > 0)
  const [busy, setBusy] = useState(false)
  const usual = starterSteps(name).join('\n')

  const setText = (v: string) => {
    setTextRaw(v)
    setFrom('mine')
    if (v.trim() && v !== prev.map((s) => s.text).join('\n')) keepDraft(draftKey, { text: v })
    else forgetDraft(draftKey)
  }

  // 처음 적을 때만 — 지난번 이 업무를 한 고객의 순서를 읽어 온다(못 읽으면 보통 순서로 · 이미 적기 시작했으면 바꾸지 않는다)
  useEffect(() => {
    if (kept || prev.length) return
    let alive = true
    void listClients(record.workspaceId)
      .then((all) => {
        if (!alive) return
        const hit = lastSteps(all, serviceKey, record.id)
        setLast(hit)
        setTextRaw((cur) => (cur ? cur : hit ? hit.steps.join('\n') : usual))
        if (hit) setFrom((f) => (f === 'usual' ? 'last' : f))
      })
      .catch(() => {
        if (alive) setTextRaw((cur) => cur || usual)
      })
      .finally(() => {
        if (alive) setReady(true)
      })
    return () => {
      alive = false
    }
    // 창을 열 때 한 번
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const lines = stepLines(text)
  const over = lines.length > STEP_MAX
  const gone = prev.filter((s) => s.doneOn && !stepsFromText(text, prev).some((n) => n.id === s.id)).length
  const save = async () => {
    setBusy(true)
    const ok = await onSave(withSteps(record, serviceKey, stepsFromText(text, prev)))
    setBusy(false)
    if (!ok) return
    forgetDraft(draftKey)
    onClose()
  }

  return (
    <BottomSheet title={`${name} — 하는 순서`} onClose={onClose}>
      <div className="flex flex-col gap-3" data-testid="work-steps-sheet">
        {!prev.length && (!ready || from !== 'mine') && (
          <p className="t-sub break-keep text-slate-600" data-testid="work-steps-from">
            {!ready ? '지난번에 하던 순서를 찾고 있어요…' : from === 'last' && last ? `지난번 ${josa(last.name, '과/와')} 하던 순서예요. 고쳐서 넣으세요.` : '보통 이런 순서예요. 내 방식대로 고쳐 쓰세요.'}
          </p>
        )}
        {!prev.length && last && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="어떤 순서로 시작할까요">
            {(
              [
                ['last', `${last.name}에서 하던 순서`, last.steps.join('\n')],
                ['usual', '보통 순서', usual],
              ] as const
            ).map(([k, label, body]) => (
              <button
                key={k}
                type="button"
                aria-pressed={from === k}
                data-testid={`work-steps-${k}`}
                onClick={() => {
                  setText(body)
                  forgetDraft(draftKey)
                  setFrom(k)
                }}
                className={`tap t-sub min-h-10 rounded-full border px-3 font-medium break-keep ${from === k ? 'border-brand-400 bg-brand-50 text-brand-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <label className="block text-[0.875rem] font-medium text-slate-600">
          한 줄에 하나씩
          <textarea
            value={text}
            disabled={!ready}
            onChange={(e) => setText(e.target.value)}
            rows={Math.min(12, Math.max(6, text.split('\n').length + 1))}
            data-testid="work-steps-text"
            className="mt-1 w-full rounded-(--radius-control) border border-slate-300 px-3 py-2.5 text-[1rem] leading-relaxed text-slate-900 focus:border-brand-500 focus:outline-none"
          />
        </label>
        {prev.length > 0 && <p className="t-sub break-keep text-slate-500">{gone > 0 ? `끝낸 걸음 ${gone}개가 지워져요.` : lines.length === 0 ? '모두 지우면 순서를 거두고 한 줄 칸으로 돌아가요.' : '끝낸 표시와 날짜는 그대로 남아요.'}</p>}
        {over && (
          <p role="alert" className="t-sub break-keep text-danger-700" data-testid="work-steps-over">
            {STEP_MAX}개까지 적을 수 있어요 — 지금 {lines.length}개예요. 비슷한 일을 한 줄로 묶어 주세요.
          </p>
        )}
        <Button variant="primary" className="w-full" disabled={busy || !ready || over || (lines.length === 0 && prev.length === 0)} onClick={() => void save()} data-testid="work-steps-save">
          {busy ? '저장하는 중…' : lines.length === 0 && prev.length > 0 ? '순서 거두기' : prev.length ? '고친 순서로 저장' : `${lines.length}개 넣기`}
        </Button>
      </div>
    </BottomSheet>
  )
}
