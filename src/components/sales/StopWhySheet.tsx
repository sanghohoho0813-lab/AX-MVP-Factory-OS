/**
 * D-1118 왜 멈췄나요? — 이탈 · 보류로 옮긴 바로 뒤, 한 번 눌러 까닭을 남기는 작은 창.
 *
 *  - 여러 개 골라도 되고, 안 골라도 된다([건너뛰기]). 내 화면에만 보인다.
 *  - 보류면 '언제 다시 연락할까요?' 까지 — 고르면 그날 '보낼 안내' 에 다시 연락할 글이 뜬다(적어 둔 다음 약속이 있으면 묻지 않는다).
 *  - 저장은 그 순간 저장된 판에(`editClient`) — 그 사이 단계를 되돌렸으면 적지 않고 그렇다고 알린다.
 * 규칙 글이다(AI 아님) · 외부 발송 0.
 */
import { useState } from 'react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { DayInput } from '../ui/DayInput'
import type { ClientOpsRecord } from '../../types/clientOps'
import { STOP_WHY, type StopWhy } from '../../services/stopWhy'
import { freshStop } from '../../services/salesPipeline'
import { pitchAddDays } from '../../services/pitchState'

export interface StopChoice {
  picks: StopWhy[]
  note: string
  /** 다시 연락할 날(보류만 · 안 정하면 '') */
  again: string
  /** 적어 둔 까닭을 모두 지우고 저장했다 */
  clear?: boolean
}

const md = (day: string) => `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))}`
const AGAIN: readonly { days: number; label: string }[] = [
  { days: 30, label: '한 달 뒤' },
  { days: 90, label: '석 달 뒤' },
  { days: 180, label: '반년 뒤' },
]

export function StopWhySheet({
  record,
  stage,
  today,
  onSave,
  onUndo,
  onClose,
}: {
  record: ClientOpsRecord
  stage: 'hold' | 'lost'
  today: string
  /** 됐으면 true(창을 닫는다) · 실패면 false(고른 것 그대로) */
  onSave: (c: StopChoice) => Promise<boolean>
  /** 방금 옮긴 것을 되돌리기 — 잘못 옮겼을 때(없으면 그리지 않는다) */
  onUndo?: () => void
  onClose: (skipped: boolean) => void
}) {
  // 다시 진행했다가 또 멈춘 곳이면 지난번 까닭을 미리 켜 두지 않는다
  const had = freshStop(record)
  const [picks, setPicks] = useState<StopWhy[]>(had?.picks ?? [])
  const [note, setNote] = useState(had?.note ?? '')
  const [again, setAgain] = useState('')
  const [busy, setBusy] = useState(false)
  const askAgain = stage === 'hold' && !record.nextAction.trim() && !record.nextActionDueDate
  const emptied = !!had && picks.length === 0 && !note.trim()
  const save = async () => {
    if (busy) return
    setBusy(true)
    try {
      if (await onSave({ picks, note: note.trim(), again, ...(emptied ? { clear: true } : {}) })) onClose(false)
    } finally {
      setBusy(false)
    }
  }
  const chip = (on: boolean) => `tap t-body min-h-11 rounded-(--radius-control) px-3 py-2 text-left font-semibold break-keep ${on ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-300' : 'text-slate-600 hover:bg-white/60'}`
  return (
    <Modal
      open
      size="md"
      title={`${record.companyName} — ${stage === 'lost' ? '왜 안 됐나요?' : '왜 멈췄나요?'}`}
      onClose={() => {
        if (!busy) onClose(true)
      }}
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          {onUndo && (
            <button type="button" disabled={busy} onClick={onUndo} className="tap t-sub mr-auto min-h-10 font-semibold text-slate-600 hover:underline" data-testid="stop-undo">
              잘못 옮겼어요
            </button>
          )}
          <Button variant="secondary" disabled={busy} onClick={() => onClose(true)} data-testid="stop-skip">
            건너뛰기
          </Button>
          <Button variant="primary" disabled={busy || (picks.length === 0 && !note.trim() && !again && !emptied)} onClick={save} data-testid="stop-save">
            {emptied && !again ? '까닭 지우기' : '적어 두기'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3" data-testid="stop-sheet">
        <p className="t-sub break-keep text-slate-600">나만 봐요. 모아서 무엇을 고칠지 보여 드려요.</p>
        <div role="group" aria-label="까닭" className="grid grid-cols-1 gap-1 rounded-(--radius-control) bg-slate-100 p-1 sm:grid-cols-2">
          {STOP_WHY.map((w) => {
            const on = picks.includes(w.key)
            return (
              <button key={w.key} type="button" aria-pressed={on} onClick={() => setPicks((p) => (on ? p.filter((k) => k !== w.key) : [...p, w.key]))} data-testid="stop-pick" data-why={w.key} className={chip(on)}>
                {on ? '✓ ' : ''}
                {w.label}
              </button>
            )
          })}
        </div>
        <label className="flex flex-col gap-1">
          <span className="t-sub font-semibold text-slate-700">들은 말(선택)</span>
          <input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} className="t-body min-h-11 w-full rounded-(--radius-control) border border-slate-300 bg-white px-3 text-slate-800 focus:border-brand-500 focus:outline-none" data-testid="stop-note" />
        </label>
        {stage === 'hold' && !askAgain && (
          <p className="t-sub break-keep text-slate-600" data-testid="stop-next">
            다음 할 일은 그대로 둬요 — {[record.nextActionDueDate ? md(record.nextActionDueDate) : '', record.nextAction.trim()].filter(Boolean).join(' ')}
          </p>
        )}
        {askAgain && (
          <div className="flex flex-col gap-1.5" data-testid="stop-again">
            <span className="t-sub font-semibold text-slate-700">언제 다시 연락할까요?</span>
            <div className="flex flex-wrap items-center gap-1.5">
              {AGAIN.map((a) => {
                const day = pitchAddDays(today, a.days)
                const on = again === day
                return (
                  <button key={a.days} type="button" aria-pressed={on} onClick={() => setAgain(on ? '' : day)} className={`tap t-sub min-h-10 rounded-full border px-3 font-semibold ${on ? 'border-slate-700 bg-white text-slate-900' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>
                    {a.label} {md(day)}
                  </button>
                )
              })}
              <DayInput value={again} min={today} clearable onDay={setAgain} aria-label="다시 연락할 날" className="t-sub min-h-10 rounded-(--radius-control) border border-slate-300 bg-white px-2 text-slate-800" />
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}
