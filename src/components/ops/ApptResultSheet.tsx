/**
 * D-1007 약속 결과 창 — 지난 약속(미팅 · 방문 · 통화)을 그 자리에서 닫는다.
 *
 *  - 하나를 고른다: 했어요 · 안 받으셨어요/못 만났어요(통화 · 만남만) · 옮겼어요(미뤄진 것 · 당겨진 것) · 취소됐어요. 고르기 전에는 다른 칸이 나오지 않는다.
 *  - 했어요: 들은 말(말로 적기) → 읽은 업체 사정 · 다음 약속을 보여 주고(고칠 수 있다) · 계약 전이면 영업 단계까지 저장 한 번.
 *  - 읽은 것은 글에 있는 것만 — 없는 날짜 · 반응을 지어내지 않는다. 규칙 계산(AI 아님) · 외부 발송 0.
 *  - 저장은 부르는 훅(useApptResult)이 한 길로 한다.
 */
import { SmsButton } from './SmsButton'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { MicButton, MicCancel } from '../chat/MicButton'
import { DictationBar } from '../chat/DictationBar'
import { useMicInput } from '../../lib/useMicInput'
import { NextStepFields } from './NextStepEditor'
import { apptOutcomeLabel, apptOutcomes, apptHeard, apptMd, apptName, apptStageOf, heardWords, replaceWords, type ApptInput, type ApptOutcome, type ApptRef } from '../../services/apptResult'
import { datedPromises, newPromisedDocs } from '../../services/promisedDocs'
import { NEXT_TIME_OPTIONS, friendlyDate, joinNextTime, relativeDay, splitNextTime } from '../../services/clientOpsNextAction'
import { isPlainCall, missKindOf, missNextText, missText, missWord, missesOf, retryDays, retryDefault } from '../../services/missed'
import { journalTouch, talkedOn, type ContactTouch } from '../../services/recontact'
import { listJournalFor } from '../../services/journalService'
import { copyText } from '../../lib/copyText'
import { suggestsFirstMeeting } from '../../services/apptKind'
import { contractReachable, withSalesStage } from '../../services/salesPipeline'
import { contractClosePath, contractSaid, contractSaidText } from '../../services/contractSaid'
import { particle } from '../../lib/josa'
import { metSure } from '../../services/metLetter'
import type { ClientOpsRecord } from '../../types/clientOps'
import { isFirstCall } from '../../services/leftWords'
import { LeftWordsLine } from '../sales/LeftWordsLine'

const SAVE_LABEL: Record<ApptOutcome, string> = { done: '기록하기', missed: '기록하기', moved: '날짜 옮기기', canceled: '취소로 적기' }
const chip = (on: boolean) => `tap t-sub min-h-10 rounded-full border px-3 font-semibold ${on ? 'border-brand-600 text-brand-700' : 'border-slate-300 text-slate-600 hover:border-slate-400'}`

export function ApptResultSheet({
  record,
  workspaceId,
  seen,
  today,
  initial = null,
  initialTo,
  initialWhy = '',
  initialDone = '',
  sender = '',
  draft,
  onDraft,
  onSave,
  onContract,
  onDetail,
  onClose,
}: {
  record: ClientOpsRecord
  workspaceId: string | null
  /** 연 때의 약속 — 창이 열린 동안 다른 데서 바뀌어도 이 약속의 결과를 적는다(저장할 때 다시 견준다) */
  seen: ApptRef
  today: string
  /** 말로 연 창은 고른 채로('방문했어' → 했어요) */
  initial?: ApptOutcome | null
  /** 말한 새 날짜 · 시각('목요일로 미뤄졌어') */
  initialTo?: { date?: string; time?: string }
  /** 그사이 약속이 바뀌어 창을 다시 그릴 때 적어 둔 까닭 */
  initialWhy?: string
  /** D-1136 전화를 눌러 연 창 — 그 날 한 것으로 */
  initialDone?: string
  /** 고객 글에 적을 내 이름(못 닿았을 때 남길 문자) */
  sender?: string
  /** 닫았다 다시 열어도 적던 말이 남게(이 탭 안) */
  draft: string
  onDraft: (text: string) => void
  /** 저장 — 됐으면 true(창을 닫는다) · 실패면 false(적은 것을 그대로 둔다) */
  onSave: (input: ApptInput) => Promise<boolean>
  /** D-1063 '계약하기로 했어' — 저장한 뒤 계약 완료 창으로(없으면 묻지 않는다) */
  onContract?: (path: string) => void
  /** 계약 전 미팅 — 받을 자료 · 관심사까지 적는 미팅 준비 화면으로(적던 말을 들고) */
  onDetail: (round: 1 | 2 | 3, memo: string) => void
  onClose: () => void
}) {
  const name = apptName(seen.text)
  // D-1136 약속에 없던 통화 — 적어 둔 앞날 약속은 그대로 두고, 사람이 바꾸겠다고 할 때만 바꾼다
  const loose = !!seen.call
  /** 적어 둔 앞날(오늘 늦게)의 통화를 미리 한 것 — 사람이 켤 때만 그 약속을 한 것으로 비운다 */
  const canBeIt = loose && record.nextActionDueDate >= today && isPlainCall(record.nextAction, record)
  // '다시 전화' 는 통화가 되면 끝나는 일이라 켜 두고, 정기 통화는 꺼 둔다(내일 것을 오늘 급한 통화로 지우지 않게)
  const retryCall = canBeIt && (isFirstCall(record.nextAction) || /^다시\s*(?:전화|통화|연락)/.test(splitNextTime(record.nextAction).base))
  const [wasIt, setWasIt] = useState(retryCall && initial !== 'missed')
  const kept = loose && !(canBeIt && wasIt) && !!(record.nextAction.trim() || record.nextActionDueDate)
  const keptWord = loose ? [record.nextActionDueDate ? friendlyDate(record.nextActionDueDate) : '', splitNextTime(record.nextAction).time, splitNextTime(record.nextAction).base].filter(Boolean).join(' ') : ''
  const seenTime = splitNextTime(seen.text).time
  const late = seen.date !== '' && seen.date < today
  // 말로 고른 채 연 창이라도 이 약속에 없는 고르기면(혼자 하는 일의 '못 만났어요') 고르지 않은 채로
  // D-1063 적다 만 말이 있으면 '했어요' 를 고른 그 자리로 — 아무것도 안 고른 창이 열리면 적던 것이 사라진 줄 안다
  const [outcome, setOutcome] = useState<ApptOutcome | null>(initial && apptOutcomes(seen.text, loose).includes(initial) ? initial : draft.trim() ? 'done' : null)
  const [memo, setMemoState] = useState(draft)
  const setMemo = (v: string) => {
    setMemoState(v)
    onDraft(v)
  }
  /** 까닭(옮겼어요 · 취소됐어요) — 들은 말과 섞이지 않게 따로 */
  const [why, setWhy] = useState(initialWhy)
  const [doneOn, setDoneOn] = useState(initialDone && initialDone <= today ? initialDone : late ? seen.date : today)
  const [otherDay, setOtherDay] = useState(false)
  const [heardOn, setHeardOn] = useState(true)
  /** 받을 서류 — 사람이 켜고 끈 것(null = 확실히 읽은 말이면 켠 채) */
  const [docsSet, setDocsSet] = useState<{ of: string; on: boolean } | null>(null)
  // 영업 단계 — 차수를 아는 미팅이면 켜 두고, 모르면(그냥 '방문') 꺼 둔다. 창이 열린 동안 고정
  const [stage] = useState(() => apptStageOf(record, seen.text))
  const [move, setMove] = useState(() => stage?.sure ?? false)
  const [busy, setBusy] = useState(false)
  // D-1134 이름만으로는 이 고객과 만난 것인지 모르는 약속('농협 방문 · 부장님 미팅') — 드릴 글은 켰을 때만
  const [letter, setLetter] = useState(false)
  const unsure = !!missKindOf(name) && !metSure(name, record)

  // 다음 약속 — 들은 말에 날짜가 있으면 저절로 펼쳐 채운다. 사람이 한 번 만지면 그대로 둔다
  const [nextSet, setNextSet] = useState<{ on: boolean; text: string; time: string; date: string } | null>(null)
  const [moved, setMoved] = useState(() => ({ text: name, time: initialTo?.time ?? seenTime, date: initialTo?.date ?? '' }))
  const [toM1, setToM1] = useState(true)

  // D-1027 못 닿았을 때 — 앞서 몇 번 못 닿았는지 · 다시 걸 날(많이 못 닿았을수록 띄워 둔다)
  const outcomes = apptOutcomes(seen.text, loose)
  const missKind = missKindOf(name) ?? 'call'
  // 업무 일기에 적은 통화가 있으면 횟수는 그 뒤부터 — 읽는 동안에는 업체 기록만으로
  const [touch, setTouch] = useState<ContactTouch | undefined>(undefined)
  const canMiss = outcomes.includes('missed')
  useEffect(() => {
    if (!canMiss) return
    let alive = true
    void listJournalFor(workspaceId, record.id).then(
      (rows) => alive && setTouch(journalTouch(rows, today).get(record.id)),
      () => undefined,
    )
    return () => {
      alive = false
    }
  }, [canMiss, workspaceId, record.id, today])
  const since = talkedOn(record, touch)
  const missed = missesOf(record, since, missKind)
  /** date '' = 아직 안 골랐다 — 못 닿은 횟수에 맞춰 저절로 */
  const [picked, setRetry] = useState(() => ({ date: initial === 'missed' && initialTo?.date ? initialTo.date : null as string | null, time: initial === 'missed' ? (initialTo?.time ?? '') : '' }))
  const retry = { ...picked, date: picked.date ?? retryDefault(today, missesOf(record, since).n) }
  const [retryOther, setRetryOther] = useState(false)
  const [copied, setCopied] = useState<'ok' | 'no' | ''>('')
  const smsText = missText(record, sender, { kind: missKind, name, date: seen.date, today, before: missed.n })

  const sendRef = useRef<(full: string) => void>(() => undefined)
  const mic = useMicInput(memo, setMemo, (full) => sendRef.current(full))
  const said = mic.liveText
  /** 듣는 중에 창을 닫거나 다른 결과를 고르면 — 마이크를 끄고 지금까지 들은 말은 칸에 남긴다 */
  const settleMic = () => {
    if (!mic.listening) return
    const kept = mic.liveText
    mic.cancel()
    setMemo(kept)
  }
  const choose = (o: ApptOutcome) => {
    if (o !== 'done') settleMic()
    if (o !== outcome) setWasIt(o === 'done' && retryCall)
    setOutcome(o)
  }
  /** 만난 날 — '다음 주 화요일' 은 그날부터 센다(약속도 서류도 같은 날로) */
  const met = doneOn && doneOn <= today ? doneOn : today
  const heard = useMemo(() => (outcome === 'done' ? apptHeard(said, record, today, met) : { answers: [], numbers: [], next: null }), [outcome, said, record, today, met])
  const words = heardWords(heard)
  /** 서류에서 읽은 값 · 확인한 값과 다른 숫자(직원 수 12명 → 32명) — 사람이 켤 때만 바꾼다 */
  const replaces = replaceWords(heard)
  const [replaceSet, setReplaceSet] = useState('')
  const replaceOn = replaces.length > 0 && replaceSet === replaces.join('|')
  const setReplaceOn = (on: boolean) => setReplaceSet(on ? replaces.join('|') : '')
  /** 보내 주시기로 한 서류 — '요청한 서류' 에 같이 적어 두면 3일째 다시 부탁할 때 · 받았는지 볼 때 빠지지 않는다 */
  const readDocs = (memo: string) => [...newPromisedDocs(memo, record, met, today), ...datedPromises(memo, record, met, today)]
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const docs = useMemo(() => (outcome === 'done' ? readDocs(said) : []), [outcome, said, record, today, met])
  const docsSure = docs.every((d) => d.sure)
  // 켜고 끈 것은 그때 보인 서류에만 — 말이 이어져 다른 서류가 읽히면 처음 값으로
  const docsOf = docs.map((d) => d.name + d.due).join('|')
  const docsPick = docsSet?.of === docsOf ? docsSet.on : null
  const docsOn = docsPick ?? docsSure
  const setDocsOn = (on: boolean) => setDocsSet({ of: docsOf, on })
  const read = heard.next ? { on: true, ...(({ base, time }) => ({ text: base, time }))(splitNextTime(heard.next.text)), date: heard.next.date } : null
  const next = nextSet ?? (kept ? null : read) ?? { on: false, text: '', time: '', date: '' }
  const patchNext = (p: Partial<typeof next>) => setNextSet({ ...next, ...p })
  /** 옮긴 뒤 단계에 맞는 '자주 쓰는 말'(1차를 마쳤으면 '자료 받기 · 2차 미팅') */
  const suggestFor = useMemo(() => (outcome === 'done' && stage?.canMove && move ? withSalesStage(record, stage.to) : record), [outcome, stage, move, record])
  const firstMeeting = outcome !== 'moved' && next.on && suggestsFirstMeeting(suggestFor, next.text, next.date)

  const nextFilled = next.on && (next.text.trim() !== '' || next.date !== '')
  const past = (d: string) => d !== '' && d < today
  const movedText = joinNextTime(moved.text.trim() || name, moved.time)
  const sameMove = moved.date === seen.date && movedText === seen.text
  const blocked = !outcome || busy || (outcome === 'moved' ? !moved.date || past(moved.date) || sameMove : outcome === 'missed' ? !kept && (!retry.date || past(retry.date)) : past(next.on ? next.date : ''))
  const noted = !!stage && (stage.sure || (stage.canMove && move))
  // D-1063 들은 말에 '계약하기로' 가 있으면 저장하고 바로 계약 완료 창으로(앞날의 계약이면 꺼 둔 채)
  const deal = useMemo(() => (outcome === 'done' && onContract && contractReachable(record) ? contractSaid(said) : null), [outcome, said, record, onContract])
  const [dealPick, setDealPick] = useState<boolean | null>(null)
  const dealOn = !!deal && (dealPick ?? !deal.later)

  const save = async (text: string) => {
    if (!outcome || blocked) return
    // 듣던 마지막 말이 방금 굳었으면 그 말에서 다시 읽는다(사람이 고친 다음 약속은 그대로)
    const last = outcome === 'done' && !nextSet && !kept ? apptHeard(text, record, today, met).next : null
    setBusy(true)
    try {
      const ok = await onSave({
        outcome,
        memo: outcome === 'done' ? text : why,
        doneOn,
        next: outcome === 'moved' ? { text: movedText, date: moved.date } : outcome === 'missed' ? (kept ? null : { text: joinNextTime(loose ? '다시 전화' : missNextText(name, missKind), retry.time), date: retry.date }) : nextFilled ? { text: joinNextTime(next.text.trim() || name, next.time), date: next.date } : last,
        heard: heardOn,
        replace: replaceOn,
        docs: docsPick ?? readDocs(text).every((d) => d.sure),
        move: !!stage?.canMove && move,
        toM1: firstMeeting && toM1,
        letter: unsure && letter,
        wasIt: canBeIt && wasIt && outcome === 'done',
      })
      if (ok) {
        const agreed = dealOn ? (contractSaid(text) ?? deal) : null
        onClose()
        if (agreed) onContract?.(contractClosePath(record.id, agreed))
      }
    } finally {
      setBusy(false)
    }
  }
  sendRef.current = (full) => void save(full)

  // 하나 고르기 — 화살표 키로 옮기고 Tab 은 고른 칸 하나에만 선다(반응 남기기 창과 같은 꼴)
  const group = useRef<HTMLDivElement>(null)
  const onArrow = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const at = outcome ? outcomes.indexOf(outcome) : step > 0 ? -1 : 0
    const to = outcomes[(at + step + outcomes.length) % outcomes.length]
    choose(to)
    group.current?.querySelector<HTMLButtonElement>(`[data-outcome="${to}"]`)?.focus()
  }

  const check = (on: boolean, set: (v: boolean) => void, testId: string, text: React.ReactNode) => (
    <label className="t-sub flex min-h-10 cursor-pointer items-center gap-2 text-slate-700">
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} data-testid={testId} className="size-5 shrink-0 accent-brand-600" />
      <span className="min-w-0 break-keep">{text}</span>
    </label>
  )

  return (
    <Modal
      open
      size="md"
      title={`${record.companyName} — ${loose ? '통화 결과' : '약속 결과'}`}
      // 저장하는 동안에는 닫지 않는다 — 닫힌 뒤 저장이 실패하면 적은 말이 사라진다
      onClose={() => {
        if (busy) return
        settleMic()
        onClose()
      }}
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          {outcome === 'done' && stage && (
            <button type="button" onClick={() => {
              settleMic()
              onDetail(stage.round, said)
            }} disabled={busy} data-testid="appt-detail" className="tap t-sub mr-auto min-h-10 font-semibold text-slate-600 hover:text-brand-700 hover:underline">
              받을 자료까지 자세히 적기
            </button>
          )}
          <Button variant="primary" disabled={blocked} onClick={() => {
            // 듣는 중이면 마지막 말이 굳은 뒤 저장 · 아직 아무 말도 안 했으면 마이크만 끄고 적힌 그대로
            if (mic.listening && outcome === 'done' && said.trim() !== memo.trim()) return mic.sendNow()
            settleMic()
            void save(memo)
          }} data-testid="appt-save">
            {busy ? '저장 중…' : outcome ? SAVE_LABEL[outcome] : '기록하기'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3" data-testid="appt-sheet">
        <p className="t-body break-keep text-slate-800" data-testid="appt-what">
          <strong className="font-semibold">{name}</strong>
          {seen.date && (
            <span className="text-slate-600">
              {' '}
              · {friendlyDate(seen.date)}
              {seenTime ? ` ${seenTime}` : ''} · <span className="whitespace-nowrap">{relativeDay(seen.date, today)}</span>
            </span>
          )}
        </p>
        {isFirstCall(seen.text) && <LeftWordsLine record={record} max={90} />}
        <div ref={group} role="radiogroup" aria-label={loose ? '통화 결과' : '약속 결과'} onKeyDown={onArrow} className={`grid gap-1 rounded-(--radius-control) bg-slate-100 p-1 ${outcomes.length === 4 ? 'grid-cols-2 sm:grid-cols-4' : outcomes.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
          {outcomes.map((o, i) => (
            <button
              key={o}
              type="button"
              role="radio"
              aria-checked={outcome === o}
              tabIndex={outcome === o || (!outcome && i === 0) ? 0 : -1}
              onClick={() => choose(o)}
              data-testid="appt-outcome"
              data-outcome={o}
              className={`tap t-body min-h-11 rounded-(--radius-control) px-1.5 py-2 leading-snug font-semibold break-keep ${outcome === o ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-300' : 'text-slate-600 hover:bg-white/60'}`}
            >
              {loose && o === 'done' ? '통화했어요' : apptOutcomeLabel(o, seen.text)}
            </button>
          ))}
        </div>

        {outcome === 'done' && late && (
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="언제 했나요">
            <span className="t-sub mr-1 font-semibold text-slate-700">언제 했나요?</span>
            {[
              { d: seen.date, label: `${loose ? '전화한 날' : '약속한 날'} ${apptMd(seen.date)}` },
              { d: today, label: '오늘' },
            ].map((x) => (
              <button
                key={x.d}
                type="button"
                aria-pressed={!otherDay && doneOn === x.d}
                onClick={() => {
                  setOtherDay(false)
                  setDoneOn(x.d)
                }}
                data-testid="appt-done-on"
                data-date={x.d}
                className={chip(!otherDay && doneOn === x.d)}
              >
                {x.label}
              </button>
            ))}
            {otherDay ? (
              <input
                type="date"
                value={doneOn}
                max={today}
                onChange={(e) => setDoneOn(e.target.value && e.target.value <= today ? e.target.value : seen.date)}
                aria-label="실제로 한 날짜"
                data-testid="appt-done-date"
                className="t-sub h-10 rounded-(--radius-control) border border-slate-300 bg-white px-2 text-slate-700"
              />
            ) : (
              <button type="button" onClick={() => setOtherDay(true)} data-testid="appt-done-other" className={chip(false)}>
                다른 날
              </button>
            )}
          </div>
        )}

        {outcome === 'moved' && (
          <div className="flex flex-col gap-3" data-testid="appt-moved">
            <NextStepFields record={record} today={today} text={moved.text} time={moved.time} date={moved.date} onText={(text) => setMoved((m) => ({ ...m, text }))} onTime={(time) => setMoved((m) => ({ ...m, time }))} onDate={(date) => setMoved((m) => ({ ...m, date }))} />
            {past(moved.date) && <p className="t-sub text-danger-700">지난 날이에요 — 바뀐 날짜를 골라 주세요</p>}
          </div>
        )}

        {outcome === 'missed' && (
          <div className="flex flex-col gap-3" data-testid="appt-missed">
            {missed.n > 0 && (
              <p className="t-sub break-keep text-slate-700" data-testid="appt-missed-before">
                {missWord(missed.n, missKind)} · 마지막 {apptMd(missed.day)}
              </p>
            )}
            {kept ? (
              <p className="t-sub break-keep text-slate-700" data-testid="appt-kept">
                다음 약속({keptWord})은 그대로 둬요
              </p>
            ) : (
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="다시 걸 날">
              <span className="t-sub mr-1 font-semibold text-slate-700">다시 걸 날</span>
              {[today, ...retryDays(today)].map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={!retryOther && retry.date === d}
                  onClick={() => {
                    setRetryOther(false)
                    setRetry((x) => ({ ...x, date: d }))
                  }}
                  data-testid="appt-retry"
                  data-date={d}
                  className={chip(!retryOther && retry.date === d)}
                >
                  {d === today ? '오늘 이따' : `${apptMd(d)}(${friendlyDate(d).slice(-2, -1)})`}
                </button>
              ))}
              {retryOther || ![today, ...retryDays(today)].includes(retry.date) ? (
                <input
                  type="date"
                  value={retry.date}
                  min={today}
                  onChange={(e) => {
                    setRetryOther(true)
                    setRetry((x) => ({ ...x, date: e.target.value }))
                  }}
                  aria-label="다시 걸 날짜"
                  data-testid="appt-retry-date"
                  className="t-sub h-10 rounded-(--radius-control) border border-slate-300 bg-white px-2 text-slate-700"
                />
              ) : (
                <button type="button" onClick={() => setRetryOther(true)} data-testid="appt-retry-other" className={chip(false)}>
                  다른 날
                </button>
              )}
              <select
                value={retry.time}
                onChange={(e) => setRetry((x) => ({ ...x, time: e.target.value }))}
                aria-label="다시 걸 시각"
                data-testid="appt-retry-time"
                className="t-sub h-10 rounded-full border border-slate-300 bg-white pl-3 text-slate-700"
              >
                <option value="">시각 안 정함</option>
                {retry.time && !NEXT_TIME_OPTIONS.includes(retry.time) && <option value={retry.time}>{retry.time}</option>}
                {NEXT_TIME_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            )}
            {!kept && past(retry.date) && <p className="t-sub text-danger-700">지난 날이에요 — 다시 걸 날을 골라 주세요</p>}
            <div className="flex flex-col gap-1">
              <div className="flex min-h-10 items-center justify-between gap-2">
                <span className="t-sub font-semibold text-slate-700">남길 문자(선택)</span>
                <span className="flex items-center gap-4">
                  <SmsButton look="link" phone={record.contactPhone} text={smsText} name={record.companyName} testId="appt-missed-sms" />
                <button
                  type="button"
                  onClick={() => void copyText(smsText).then((ok) => setCopied(ok ? 'ok' : 'no'))}
                  data-testid="appt-missed-copy"
                  className="tap t-sub min-h-10 font-semibold text-brand-700 hover:underline"
                >
                  {copied === 'ok' ? '복사했어요' : '문구 복사'}
                </button>
                </span>
              </div>
              <p className="t-sub rounded-(--radius-control) border border-slate-200 px-3 py-2 break-keep whitespace-pre-line text-slate-800 select-text" data-testid="appt-missed-text">
                {smsText}
              </p>
              {copied === 'no' && <p className="t-sub text-danger-700">복사하지 못했어요 — 글을 길게 눌러 복사해 주세요</p>}
            </div>
          </div>
        )}

        {outcome && (
          <div className="flex flex-col gap-1">
            <div className="flex min-h-10 items-center justify-between gap-2">
              <label htmlFor="appt-memo" className="t-sub font-semibold text-slate-700">
                {outcome === 'done' ? '들은 말' : outcome === 'missed' ? '메모' : '까닭'}(선택)
              </label>
              {outcome === 'done' && (
                <span className="flex items-center">
                  <MicCancel mic={mic} testId="appt-mic-cancel" />
                  <MicButton mic={mic} testId="appt-mic" />
                </span>
              )}
            </div>
            <textarea
              id="appt-memo"
              value={outcome === 'done' ? said : why}
              readOnly={busy || (outcome === 'done' && mic.listening)}
              onChange={(e) => (outcome === 'done' ? setMemo : setWhy)(e.target.value)}
              rows={outcome === 'done' ? 3 : 1}
              maxLength={4000}
              placeholder={outcome === 'done' ? '예: 직원 2명 더 뽑는대요. 9월 17일 오후 2시에 다시 방문하기로' : outcome === 'missed' ? '예: 직원분이 오후에 다시 걸라고 하심' : '예: 대표님 출장'}
              className="t-body min-h-11 w-full resize-y rounded-(--radius-control) border border-slate-300 px-3 py-2 break-keep focus:border-brand-500 focus:outline-none"
              data-testid="appt-memo"
            />
            {outcome === 'done' && mic.listening && <DictationBar speaking={mic.speaking} elapsedMs={mic.elapsedMs} idleLeftMs={mic.idleLeftMs} prefix="appt" />}
            {outcome === 'done' && (
              <p className="t-meta break-keep text-slate-500" data-testid="appt-memo-where">
                {noted ? '미팅 기록에 남아요 — 다음 미팅 준비 때 다시 보여요' : '내 업무 일기에 남아요 — 나만 봐요'}
              </p>
            )}
          </div>
        )}

        {outcome === 'done' && words.length > 0 && check(heardOn, setHeardOn, 'appt-heard', <>업체 정보에도 적기 — <strong className="font-semibold">{words.slice(0, 4).join(' · ')}</strong>{words.length > 4 ? ` 외 ${words.length - 4}` : ''}</>)}
        {outcome === 'done' && replaces.length > 0 && check(replaceOn, setReplaceOn, 'appt-replace', <>서류에서 확인한 값 바꾸기 — <strong className="font-semibold">{replaces.join(' · ')}</strong> · 맞으면 켜 주세요</>)}
        {outcome === 'done' && docs.length > 0 && check(docsOn, setDocsOn, 'appt-docs', <>받을 서류로 적기 — <strong className="font-semibold">{docs.slice(0, 3).map((d) => `${d.name}${d.due ? `(${apptMd(d.due)}까지)` : ''}`).join(' · ')}</strong>{docs.length > 3 ? ` 외 ${docs.length - 3}` : ''}{docsSure ? '' : ' · 맞으면 켜 주세요'}</>)}
        {outcome === 'done' && stage?.canMove && check(move, setMove, 'appt-move', <>영업 단계를 <strong className="font-semibold">{stage.label}</strong>{particle(stage.label, '으로/로')} 옮기기</>)}

        {outcome === 'done' && unsure && check(letter, setLetter, 'appt-letter', <>저장하고 이 고객께 드릴 <strong className="font-semibold">감사 글</strong> 보기</>)}
        {deal && check(dealOn, setDealPick, 'appt-contract', <>저장하고 <strong className="font-semibold">계약 완료 창</strong> 열기{contractSaidText(deal) ? ` — ${contractSaidText(deal)}` : ''}{deal.later ? ' · 계약했으면 켜 주세요' : ''}</>)}

        {(outcome === 'done' || outcome === 'canceled') && (
          <div className="flex flex-col gap-2" data-testid="appt-next">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="다음 약속">
              <span className="t-sub mr-1 font-semibold text-slate-700">다음 약속</span>
              <button type="button" aria-pressed={!next.on} onClick={() => patchNext({ on: false })} data-testid="appt-next-off" className={chip(!next.on)}>
                {kept ? '지금 약속 그대로' : '안 정함'}
              </button>
              <button type="button" aria-pressed={next.on} onClick={() => kept && read && !nextSet ? setNextSet({ ...read }) : patchNext({ on: true, text: next.text || (outcome === 'canceled' ? name : ''), time: next.time || (outcome === 'canceled' ? seenTime : '') })} data-testid="appt-next-on" className={chip(next.on)}>
                {kept ? '바꾸기' : '정하기'}
              </button>
            </div>
            {kept && !next.on && (
              <p className="t-sub break-keep text-slate-700" data-testid="appt-kept">
                {keptWord}
              </p>
            )}
            {canBeIt && outcome === 'done' && check(wasIt, setWasIt, 'appt-was-it', <>이 통화가 그 약속이었어요 — <strong className="font-semibold">{keptWord}</strong>{particle(keptWord, '은/는')} 마친 것으로</>)}
            {/* 들은 말에서 읽은 날짜는 한 줄로 — 맞으면 그대로 저장 · 다르면 [고치기] */}
            {read && !nextSet && (
              <div className="flex flex-wrap items-center gap-x-2 rounded-(--radius-control) border border-slate-200 px-3 py-1" data-testid="appt-next-read">
                <span className="t-sub min-w-0 flex-1 break-keep text-slate-800">
                  <strong className="font-semibold">
                    {friendlyDate(read.date)}
                    {read.time ? ` ${read.time}` : ''}
                  </strong>{' '}
                  {read.text || name} <span className="text-slate-500">— 들은 말에서 읽었어요</span>
                </span>
                <button type="button" onClick={() => setNextSet({ ...read })} data-testid="appt-next-fix" className="tap t-sub min-h-10 font-semibold text-brand-700 hover:underline">
                  {kept ? '이 날로 바꾸기' : '고치기'}
                </button>
              </div>
            )}
            {next.on && nextSet && (
              <>
                <NextStepFields record={suggestFor} today={today} text={next.text} time={next.time} date={next.date} onText={(text) => patchNext({ text })} onTime={(time) => patchNext({ time })} onDate={(date) => patchNext({ date })} />
                {past(next.date) && <p className="t-sub text-danger-700">지난 날이에요 — 다음 약속 날짜를 골라 주세요</p>}
              </>
            )}
            {firstMeeting && check(toM1, setToM1, 'appt-tom1', <>영업 단계를 <strong className="font-semibold">1차 미팅 예정</strong>으로 옮기기</>)}
          </div>
        )}
      </div>
    </Modal>
  )
}
