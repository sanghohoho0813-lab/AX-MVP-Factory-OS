/**
 * D-1132 1주일치 주제 한 줄 — 무엇에 대해 쓰는지 보고, [바꾸기] 로 셋까지 고른다(AI 를 부르기 전에).
 */
import { useState } from 'react'
import { Check } from 'lucide-react'
import { Button } from '../../../components/ui/Button'
import { cleanTopic } from '../../../services/marketing/contentPack'
import { WEEK_TOPIC_MAX } from '../../../services/marketing/weekPick'
import { topicLabels, type MyTopic } from '../../../services/marketing/myTopics'

/** 처음 보이는 고를 것 — 나머지는 [더 보기] */
const FIRST = 8

export function WeekTopicRow({
  topics,
  choices,
  picked,
  readOnly,
  onSave,
}: {
  /** 지금 쓸 주제(본업 자리) */
  topics: readonly string[]
  choices: readonly MyTopic[]
  /** 직접 고른 것인가 — [저절로 고르기] 를 보일지 */
  picked: boolean
  readOnly: boolean
  onSave: (topics: string[]) => Promise<boolean>
}) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<string[]>([])
  const [all, setAll] = useState(false)
  const [own, setOwn] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const start = () => {
    setDraft([...topics].slice(0, WEEK_TOPIC_MAX))
    setAll(false)
    setOwn('')
    setFailed(false)
    setOpen(true)
  }
  const save = async (list: string[]) => {
    if (busy) return
    setBusy(true)
    setFailed(false)
    const ok = await onSave(list).catch(() => false)
    setBusy(false)
    if (ok) setOpen(false)
    else setFailed(true)
  }
  const toggle = (t: string) => setDraft((d) => (d.includes(t) ? d.filter((x) => x !== t) : d.length >= WEEK_TOPIC_MAX ? d : [...d, t]))
  const typed = cleanTopic(own)
  const addOwn = () => {
    if (typed.length < 2 || draft.length >= WEEK_TOPIC_MAX || draft.includes(typed)) return
    setDraft((d) => [...d, typed])
    setOwn('')
  }
  const names = [...new Set([...topics, ...draft, ...choices.map((c) => c.topic)])]
  const labelOf = (t: string) => choices.find((c) => c.topic === t)
  const shown = all ? names : names.slice(0, Math.max(FIRST, topics.length + 2))
  const labels = topicLabels(shown, choices)
  const full = draft.length >= WEEK_TOPIC_MAX
  if (!topics.length) return null
  return (
    <div className="flex min-w-0 flex-col gap-2" data-testid="mk-week-pick">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2">
        <p className="t-sub min-w-0 flex-1 break-keep text-slate-700 [overflow-wrap:anywhere]" data-testid="mk-week-pick-now">
          이번 주 주제 — <b className="font-semibold text-slate-900">{topicLabels(topics, choices).join(' · ')}</b>
        </p>
        {!readOnly && !open && (
          <button type="button" onClick={start} className="tap t-sub inline-flex min-h-11 items-center rounded-(--radius-control) px-2 font-semibold text-brand-700 hover:bg-slate-50" data-testid="mk-week-pick-open">
            바꾸기
          </button>
        )}
      </div>
      {open && (
        <div className="flex flex-col gap-3 rounded-(--radius-card) border border-slate-200 bg-white p-3" data-testid="mk-week-pick-box">
          <p className="t-sub break-keep text-slate-700" role="status">
            셋까지 골라요 · {draft.length}개 고름{full ? ' — 바꾸려면 하나를 먼저 빼 주세요' : ''}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {shown.map((t, i) => {
              const on = draft.includes(t)
              const c = labelOf(t)
              return (
                <button
                  key={t}
                  type="button"
                  title={labels[i] === t ? undefined : t}
                  data-topic={t}
                  aria-pressed={on}
                  disabled={!on && full}
                  onClick={() => toggle(t)}
                  className={`tap t-sub inline-flex min-h-11 items-center gap-1 rounded-full border bg-white px-3.5 font-semibold break-keep disabled:opacity-50 ${on ? 'border-brand-600 text-brand-700' : 'border-slate-300 text-slate-700'}`}
                  data-testid="mk-week-pick-chip"
                >
                  {on && <Check aria-hidden="true" className="size-4 shrink-0" />}
                  {labels[i]}
                  {!!c?.asked && c.asked > 1 && <span className="font-normal text-slate-600"> · 고객 {c.asked}곳</span>}
                </button>
              )
            })}
            {!all && names.length > shown.length && (
              <button type="button" onClick={() => setAll(true)} className="tap t-sub inline-flex min-h-11 items-center px-2 font-semibold text-brand-700 hover:underline" data-testid="mk-week-pick-more">
                {names.length - shown.length}개 더 보기
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={own}
              onChange={(e) => setOwn(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  addOwn()
                }
              }}
              maxLength={40}
              placeholder="직접 적기 — 예) 직원 퇴직금"
              aria-label="이번 주 주제 직접 적기"
              className="t-body min-h-11 min-w-0 flex-1 basis-48 rounded-(--radius-control) border border-slate-300 bg-white px-3"
              data-testid="mk-week-pick-own"
            />
            <Button variant="secondary" onClick={addOwn} disabled={typed.length < 2 || full} data-testid="mk-week-pick-add">
              넣기
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" onClick={() => void save(draft)} disabled={busy || !draft.length} data-testid="mk-week-pick-save">
              {busy ? '저장 중…' : '이 주제로 하기'}
            </Button>
            {picked && (
              <Button variant="secondary" onClick={() => void save([])} disabled={busy} data-testid="mk-week-pick-auto">
                저절로 고르기
              </Button>
            )}
            <Button variant="ghost" onClick={() => setOpen(false)}>
              닫기
            </Button>
          </div>
          {failed && (
            <p role="alert" className="t-sub break-keep text-danger-700">
              저장하지 못했어요 — 다시 눌러 주세요.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
