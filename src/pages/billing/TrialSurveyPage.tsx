/**
 * D-750 무료 기간 설문 — /billing/survey · 한 화면 한 질문(토스식 · 큰 단추 · 60대도 쉽게).
 *
 *  - 1/5 ~ 4/5: 고르면 바로 다음 질문(한 번 누름) · [← 이전] 으로 돌아가 바꿀 수 있다.
 *  - 5/5: 더 있었으면 하는 것(자유 글 · 비워도 됨 · 500자) → [보내고 무료 N일 더 받기].
 *  - 끝나면 '무료 기간이 M월 D일까지로 늘었어요' 한 줄 + [오늘 화면으로]. 두 번 눌러도 한 번(DB 가 한 번만 받는다).
 *  - 대상이 아니면(이미 답함 · 결제함 · 꺼짐 · 무료 기간 계정 아님) 까닭 한 줄 + [설정으로].
 */
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../../components/ui/PageHeader'
import { Button } from '../../components/ui/Button'
import { koDay } from '../../services/aiAccess'
import {
  SURVEY_QUESTIONS,
  SURVEY_WISH_MAX,
  loadSurveyState,
  submitSurvey,
  surveyDoneText,
  type SurveyAnswers,
  type SurveyKey,
  type SurveyState,
} from '../../services/trialSurvey'

type View = { kind: 'loading' } | { kind: 'closed'; s: SurveyState | null } | { kind: 'ask' } | { kind: 'done'; until: string | null }

function closedText(s: SurveyState | null): string {
  if (!s) return '구독 고객 계정에서만 설문을 받을 수 있어요.'
  if (s.reason === 'done') return `이미 설문에 답하셨어요${s.untilAfter ? ` — 무료 기간은 ${koDay(s.untilAfter)}까지예요` : ''}.`
  if (s.reason === 'paid') return '이미 결제하셔서 설문 없이 쓰고 계세요.'
  if (s.reason === 'off') return '지금은 설문을 받지 않고 있어요.'
  return '무료 기간 계정에서만 설문을 받을 수 있어요.'
}

export function TrialSurveyPage() {
  const [view, setView] = useState<View>({ kind: 'loading' })
  const [s, setS] = useState<SurveyState | null>(null)
  const [step, setStep] = useState(0)
  const [a, setA] = useState<SurveyAnswers>({})
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  useEffect(() => {
    let alive = true
    void loadSurveyState(true).then((st) => {
      if (!alive) return
      setS(st)
      setView(st?.available ? { kind: 'ask' } : { kind: 'closed', s: st })
    })
    return () => {
      alive = false
    }
  }, [])

  const days = s?.days ?? 7
  const q = SURVEY_QUESTIONS[step]
  const total = SURVEY_QUESTIONS.length
  const pick = (value: string) => {
    setA((prev) => ({ ...prev, [q.key as SurveyKey]: value }))
    setNote('')
    setStep((n) => Math.min(total - 1, n + 1))
  }
  const send = async () => {
    if (busy) return
    setBusy(true)
    setNote('')
    const r = await submitSurvey(a)
    setBusy(false)
    if (r.ok) setView({ kind: 'done', until: r.activeUntil })
    else setNote(r.message)
  }

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-5" data-testid="survey" data-view={view.kind} data-step={view.kind === 'ask' ? step + 1 : undefined}>
      <PageHeader title={`설문 5개 · 무료 ${days}일 더`} showOnPhone />
      <section className="rounded-(--radius-panel) border border-slate-200 bg-white p-5">
        {view.kind === 'loading' && <p className="t-body text-slate-600">불러오고 있어요…</p>}

        {view.kind === 'closed' && (
          <>
            <p className="t-body break-keep text-slate-800" data-testid="survey-closed">
              {closedText(view.s)}
            </p>
            <Link to="/settings?focus=billing" className="tap mt-4 inline-flex min-h-11 items-center font-semibold text-brand-700 underline">
              설정으로
            </Link>
          </>
        )}

        {view.kind === 'done' && (
          <>
            <p className="t-section break-keep text-slate-900" data-testid="survey-done">
              {surveyDoneText(view.until)}
            </p>
            <p className="t-body mt-1 break-keep text-slate-700">답해 주셔서 고마워요. 더 좋게 만드는 데 쓸게요.</p>
            <Link to="/" className="tap mt-4 inline-flex min-h-11 items-center rounded-(--radius-control) bg-brand-600 px-4 font-semibold text-white hover:bg-brand-700" data-testid="survey-home">
              오늘 화면으로
            </Link>
          </>
        )}

        {view.kind === 'ask' && (
          <>
            <div className="flex items-center justify-between gap-3">
              <span className="t-sub font-semibold text-slate-600" data-testid="survey-progress">
                {step + 1} / {total}
              </span>
              {step > 0 && (
                <button type="button" className="t-sub min-h-10 px-1 font-semibold text-slate-700 underline" onClick={() => setStep((n) => Math.max(0, n - 1))} data-testid="survey-back">
                  ← 이전
                </button>
              )}
            </div>
            <h2 className="t-section mt-2 break-keep text-slate-900" data-testid="survey-question">
              {q.title(s?.price ?? 0)}
            </h2>
            {q.choices.length > 0 ? (
              <div className="mt-4 flex flex-col gap-2" role="list">
                {q.choices.map((c) => {
                  const on = a[q.key as SurveyKey] === c.value
                  return (
                    <button
                      key={c.value}
                      type="button"
                      role="listitem"
                      onClick={() => pick(c.value)}
                      className={`t-body min-h-12 w-full rounded-(--radius-control) border bg-white px-4 text-left break-keep hover:bg-slate-50 ${on ? 'border-brand-500 font-semibold text-brand-700' : 'border-slate-200 text-slate-900'}`}
                      data-testid="survey-choice"
                      data-value={c.value}
                    >
                      {c.label}
                    </button>
                  )
                })}
              </div>
            ) : (
              <>
                <textarea
                  value={a.wish ?? ''}
                  onChange={(e) => setA((prev) => ({ ...prev, wish: e.target.value.slice(0, SURVEY_WISH_MAX) }))}
                  rows={4}
                  maxLength={SURVEY_WISH_MAX}
                  placeholder="비워도 돼요"
                  className="t-body mt-4 w-full rounded-(--radius-control) border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:border-brand-500 focus:outline-none"
                  data-testid="survey-wish"
                  aria-label="더 있었으면 하는 것 · 불편했던 점"
                />
                <p className="t-meta mt-1 text-right text-slate-600">
                  {(a.wish ?? '').length} / {SURVEY_WISH_MAX}
                </p>
                <Button variant="primary" className="mt-3 w-full" onClick={() => void send()} disabled={busy} data-testid="survey-send">
                  {busy ? '보내고 있어요…' : `보내고 무료 ${days}일 더 받기`}
                </Button>
              </>
            )}
            {note && (
              <p className="t-sub mt-3 break-keep text-danger-700" role="alert" data-testid="survey-note">
                {note}
              </p>
            )}
          </>
        )}
      </section>
    </div>
  )
}
