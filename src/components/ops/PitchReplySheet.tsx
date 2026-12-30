/**
 * D-975 반응 남기기 — 제안(맞춤 진단서 · 맞는 공고)을 알린 뒤 확인한 반응을 그 자리에서.
 *
 * 예전에는 [확인했어요] 를 누르면 할 일만 끝났다 — 고객이 뭐라고 했는지, 그다음에 무엇을 할지는 화면을 옮겨 따로 적어야 했다.
 *  - 한 번 고른다: 관심 있음 · 보류 · 필요 없음 · 아직 전달 전.
 *  - 고르면 그에 맞는 다음 할 일(글은 고칠 수 있다)과 날짜 칩이 나온다 — 넣지 않아도 된다.
 *  - '아직 전달 전' 은 확인한 것이 아니다 — 확인 날만 옮긴다.
 *  - 저장은 부르는 화면이 한다(오늘 화면 · 업체 화면이 같은 저장 길 recordPitchReply 를 쓴다).
 * 규칙 계산(AI 아님) · 외부 발송 0 · 금액 · 판정 숫자를 적지 않는다.
 */
import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { PITCH_REPLIES, PITCH_REPLY_LABEL, daysLabel, pitchAddDays, pitchReplyNext, type PitchKind, type PitchReply } from '../../services/pitchState'

/** 창이 넘기는 값 — 저장 길(recordPitchReply)에 그대로 실린다 */
export interface PitchReplyChoice {
  reply: PitchReply
  /** 들은 말(선택 · unsent 면 '') */
  memo: string
  /** 다음 할 일(yes · later — 넣지 않으면 null) / unsent 는 다시 확인할 날 */
  next: { content: string; due: string } | null
}

const HINT: Record<PitchReply, string> = {
  yes: '진행해 보자고 하셨어요',
  later: '지금은 아니고 나중에',
  no: '이번 제안은 안 하신대요',
  unsent: '아직 못 드렸거나 못 보셨어요',
}

const md = (day: string) => `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))}`

export function PitchReplySheet({
  companyName,
  did,
  picks,
  today,
  kind = 'diag',
  closes = '',
  onSave,
  onClose,
}: {
  companyName: string
  /** 무엇을 언제 했나 한 줄 — '12/14 진단서 인쇄' */
  did: string
  /** 그때 제안한 것(이름) */
  picks: readonly string[]
  today: string
  kind?: PitchKind
  /** D-1065 그 공고의 마감일(알 때만) — '보류' 뒤 다시 연락할 날을 마감 전으로 */
  closes?: string
  /** 저장 — 됐으면 true(창을 닫는다) · 실패면 false(적은 것을 그대로 둔다) */
  onSave: (choice: PitchReplyChoice) => Promise<boolean>
  onClose: () => void
}) {
  const [reply, setReply] = useState<PitchReply | null>(null)
  const [memo, setMemo] = useState('')
  // 다음 할 일 — 반응을 고르면 그 반응의 기본 글 · 날. 사람이 고치면 그대로 둔다
  const [text, setText] = useState('')
  const [days, setDays] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const left = closes ? Math.round((Date.parse(`${closes}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000) : null
  const plan = useMemo(() => (reply ? pitchReplyNext(reply, picks, kind, left) : null), [reply, picks, kind, left])

  const choose = (r: PitchReply) => {
    // 같은 것을 다시 눌러도 고쳐 둔 다음 할 일 글 · 날짜를 처음 값으로 되돌리지 않는다
    if (r === reply) return
    setReply(r)
    const p = pitchReplyNext(r, picks, kind, left)
    setText(p?.content ?? '')
    setDays(p ? p.pick : null)
  }
  const unsent = reply === 'unsent'
  // 다음 할 일 글을 비웠으면 넣지 않는다 — 넣지 않은 것을 '넣었어요' 라고 알리지 않게(저장 길도 빈 글은 건너뛴다)
  const nextOn = !!plan && days !== null && (unsent || text.trim() !== '')
  const save = async () => {
    if (!reply || busy) return
    setBusy(true)
    try {
      const next = nextOn && days !== null ? { content: text.trim(), due: pitchAddDays(today, days) } : null
      const ok = await onSave({ reply, memo: unsent ? '' : memo, next })
      if (ok) onClose()
    } finally {
      setBusy(false)
    }
  }
  // 넷 중 하나 고르기 — 화살표 키로 옮기고(고르기까지) Tab 은 고른 칸 하나에만 선다
  const group = useRef<HTMLDivElement>(null)
  const move = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const at = reply ? PITCH_REPLIES.indexOf(reply) : step > 0 ? -1 : 0
    const to = PITCH_REPLIES[(at + step + PITCH_REPLIES.length) % PITCH_REPLIES.length]
    choose(to)
    group.current?.querySelector<HTMLButtonElement>(`[data-reply="${to}"]`)?.focus()
  }
  return (
    <Modal
      open
      size="md"
      title={`${companyName} — 반응 남기기`}
      // 저장하는 동안에는 닫지 않는다 — 닫힌 뒤 저장이 실패하면 적은 말이 사라진다
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="primary" disabled={!reply || busy || (unsent && days === null)} onClick={save} data-testid="pitch-reply-save">
            {unsent ? '확인 날 옮기기' : '기록하고 끝내기'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3" data-testid="pitch-reply-sheet">
        <p className="t-sub break-keep text-slate-600" data-testid="pitch-reply-what">
          {did}
          {picks.length > 0 ? ` · ${kind === 'grants' ? '공고' : '제안'}: ${picks.slice(0, 3).join(' · ')}` : ''}
        </p>
        {/* 넷 중 하나 — 회색 판 + 흰 칸(고른 칸만 흰 바탕 · 진한 칸은 아래 주 단추 하나) */}
        <div ref={group} role="radiogroup" aria-label="고객 반응" onKeyDown={move} className="grid grid-cols-2 gap-1 rounded-(--radius-control) bg-slate-100 p-1">
          {PITCH_REPLIES.map((r, i) => (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={reply === r}
              tabIndex={reply === r || (!reply && i === 0) ? 0 : -1}
              onClick={() => choose(r)}
              title={HINT[r]}
              data-testid="pitch-reply-choice"
              data-reply={r}
              className={`tap t-body min-h-11 rounded-(--radius-control) px-3 py-2 font-semibold break-keep ${reply === r ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-300' : 'text-slate-600 hover:bg-white/60'}`}
            >
              {PITCH_REPLY_LABEL[r]}
            </button>
          ))}
        </div>
        {reply && (
          <p className="t-sub break-keep text-slate-600" data-testid="pitch-reply-hint">
            {unsent ? '확인한 것으로 적지 않아요 — 다시 확인할 날만 옮겨요.' : HINT[reply]}
            {reply === 'later' && closes && left !== null ? (left < 0 ? ` · 이 공고는 ${md(closes)}에 마감됐어요` : ` · 이 공고 마감은 ${md(closes)}이에요`) : ''}
          </p>
        )}
        {reply && !unsent && (
          <label className="flex flex-col gap-1">
            <span className="t-sub font-semibold text-slate-700">들은 말(선택)</span>
            <textarea
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              rows={2}
              maxLength={300}
              placeholder="예: 내년 1월 결산 끝나고 다시 보자고 하심"
              className="t-body min-h-11 rounded-(--radius-control) border border-slate-300 px-3 py-2 break-keep"
              data-testid="pitch-reply-memo"
            />
          </label>
        )}
        {reply && plan && (
          <div className="flex flex-col gap-1.5" data-testid="pitch-reply-next">
            <span className="t-sub font-semibold text-slate-700">{unsent ? '언제 다시 확인할까요?' : '다음 할 일'}</span>
            {!unsent && (
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={200}
                disabled={days === null}
                placeholder="비워 두면 넣지 않아요"
                aria-label="다음 할 일"
                className="t-body min-h-11 rounded-(--radius-control) border border-slate-300 px-3 py-2 disabled:bg-slate-50 disabled:text-slate-400"
                data-testid="pitch-reply-next-text"
              />
            )}
            <div className="flex flex-wrap gap-1.5">
              {plan.days.map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={days === d}
                  onClick={() => setDays(d)}
                  data-testid="pitch-reply-day"
                  data-days={d}
                  className={`tap t-sub min-h-10 rounded-full border px-3 font-semibold ${days === d ? 'border-brand-600 text-brand-700' : 'border-slate-300 text-slate-600 hover:border-slate-400'}`}
                >
                  {daysLabel(d)} · {md(pitchAddDays(today, d))}
                </button>
              ))}
              {!unsent && (
                <button
                  type="button"
                  aria-pressed={days === null}
                  onClick={() => setDays(null)}
                  data-testid="pitch-reply-day-none"
                  className={`tap t-sub min-h-10 rounded-full border px-3 font-semibold ${days === null ? 'border-brand-600 text-brand-700' : 'border-slate-300 text-slate-600 hover:border-slate-400'}`}
                >
                  넣지 않음
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}
