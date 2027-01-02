/**
 * D-1138 만날 날 여쭙기 — 내 일정에서 비어 있는 때 셋 → 한 통 → 고르신 번호를 누르면 다음 약속 → 확인 한 통.
 *
 * 고르고 · 겹치는지 보는 규칙은 모두 services/askSlots(화면은 그리기만). 보내는 것은 사람이다.
 */
import { useEffect, useMemo, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import type { ClientOpsRecord } from '../../types/clientOps'
import { copyText } from '../../lib/copyText'
import { errorText } from '../../lib/errorText'
import { nowDate, nowIso } from '../../lib/appClock'
import { minutesNow } from '../../services/apptDue'
import { MAX_SLOTS, SLOT_KINDS, clashOf, heldWord, lastSlotsAsked, pickSlots, slotsWaiting, sameSlot, slotBlock, slotChoices, slotRows, slotSetNotice, slotSetText, slotText, slotTime, slotsNotice, slotsText, withSlotPicked, withSlotsClosed, type Slot, type SlotKind, type SlotPick, type SlotWorld } from '../../services/askSlots'
import { NEXT_TIME_OPTIONS, relativeDay } from '../../services/clientOpsNextAction'
import { undoEdits } from '../../services/clientMerge'
import { editClient, listClients } from '../../services/clientOpsService'
import { rememberUndo } from '../../services/command/lastUndo'
import { listDaysOff } from '../../services/daysOff'
import { listJournal } from '../../services/journalService'
import { markNoticeSent } from '../../services/noticeSend'
import { clockOf } from '../../services/notify/notifyPlan'
import { useSenderLine } from '../layout/useCurrentUser'
import { Button } from '../ui/Button'
import { DayInput } from '../ui/DayInput'
import { BottomSheet } from '../ui/primitives'
import { useToast } from '../ui/toastContext'
import { SmsButton } from './SmsButton'

const minOf = (time: string): number => {
  const m = /^(오전|오후|낮)\s*(\d{1,2})시(?:\s*(반|(\d{1,2})분))?$/.exec(time.trim())
  return m ? (clockOf(m[1], Number(m[2]), m[3] === '반' ? 30 : Number(m[4] ?? 0)) ?? 600) : 600
}
const box = 't-body min-h-11 rounded-(--radius-control) border border-slate-300 bg-white px-3 text-slate-900'

type View = 'ask' | 'wait' | 'ok'

export function AskSlotsSheet({ record, today, workspaceId, me, onSaved, onClose }: { record: ClientOpsRecord; today: string; workspaceId: string | null; /** 보낸 글을 적을 사람 */ me: string; onSaved: (r: ClientOpsRecord) => void; onClose: () => void }) {
  const { showToast } = useToast()
  const sender = useSenderLine()
  const nowMin = minutesNow(nowDate())
  const asked = useMemo(() => lastSlotsAsked(record, today), [record, today])
  // 그 뒤 다른 약속을 적었어도, 여쭌 때가 아직 남았으면 고르신 때를 누를 수 있게
  const open = !!slotsWaiting(record, today) || (!!asked && !asked.closed && slotRows(asked, today, nowMin).some((r) => !r.past))
  const [view, setView] = useState<View>(open ? 'wait' : 'ask')
  const [again, setAgain] = useState(false)
  const name = record.companyName || '이 고객'

  /* 내 일정 — 못 읽으면 빈 때를 지어내지 않는다 */
  const [world, setWorld] = useState<SlotWorld | null>(null)
  const [missed, setMissed] = useState(false)
  /** 쉬는 날만 못 읽었다 — 휴무일을 비었다고 내밀 수 있어 그렇다고 보인다 */
  const [offMissed, setOffMissed] = useState(false)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let live = true
    setMissed(false)
    void Promise.all([listClients(workspaceId), listJournal(workspaceId), listDaysOff(workspaceId).catch(() => null)]).then(
      ([clients, entries, off]) => {
        if (!live) return
        setOffMissed(off === null)
        setWorld({ clients, entries, offDays: new Map((off ?? []).map((d) => [d.date, d.name])), today, nowMin: minutesNow(nowDate()) })
      },
      () => {
        if (live) setMissed(true)
      },
    )
    return () => {
      live = false
    }
  }, [workspaceId, today, tick])

  /* 여쭙는 글 */
  const [kind, setKind] = useState<SlotKind>(asked?.kind ?? (record.businessAddress?.trim() ? 'v' : 'm'))
  const [chosen, setChosen] = useState<SlotPick[] | null>(null)
  const [fix, setFix] = useState<number | null>(null)
  const [about, setAbout] = useState('')
  const [hand, setHand] = useState<string | null>(null)
  const [took, setTook] = useState(false)
  const [busy, setBusy] = useState(false)
  const keep = again && asked && asked.kind === kind ? asked.slots : []
  const slots: SlotPick[] = chosen ?? (world ? pickSlots(record, kind, world, keep) : [])
  const made = slotsText(record, kind, slots, { sender, about, again })
  const text = hand ?? made
  const stale = hand !== null && !hand.includes(slotBlock(slots))
  /** 고친 글을 아직 가져가지 않고 닫으려 했다 — 한 번 묻는다 */
  const [leave, setLeave] = useState(false)
  const close = () => (view === 'ask' && hand !== null && !took && !leave ? setLeave(true) : onClose())

  const inOrder = (l: SlotPick[]): SlotPick[] => [...l].sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at)
  /** 때를 바꾼다 — 고쳐 쓴 글이면 번호 줄만 갈아 끼운다 */
  const setSlots = (next: SlotPick[]) => {
    if (hand !== null) setHand(hand.replace(slotBlock(slots), slotBlock(next)))
    setChosen(next)
    setTook(false)
  }
  const [swap, setSwap] = useState<SlotKind | null>(null)
  const reKind = (k: SlotKind) => {
    if (k === kind) return
    // 고쳐 쓴 글이 말없이 새 글로 바뀌지 않게 한 번 묻는다
    if (hand !== null && !took && swap !== k) return setSwap(k)
    setSwap(null)
    setKind(k)
    setChosen(null)
    setHand(null)
    setFix(null)
    setTook(false)
  }
  const other = (i: number) => {
    if (!world) return
    const list = slotChoices(record, kind, world)
    const at = list.findIndex((s) => sameSlot(s, slots[i]))
    const next = [...list.slice(at + 1), ...list.slice(0, Math.max(0, at))].find((s) => !slots.some((x) => sameSlot(x, s)))
    if (!next) return showToast('석 주 안에 비어 있는 다른 때가 없어요 — [고치기] 로 직접 골라 주세요')
    setSlots(inOrder(slots.map((s, k) => (k === i ? next : s))))
    setFix(null)
  }
  const copy = async (t: string) => {
    const ok = await copyText(t)
    if (ok) setTook(true)
    showToast(ok ? '복사했어요 — 카톡이나 문자에 붙여 보내고 [보냈어요] 를 눌러 주세요' : '복사하지 못했어요 — 글을 길게 눌러 복사해 주세요')
  }
  const mark = async (n: ReturnType<typeof slotsNotice>, label: string, done: string) => {
    if (busy) return
    setBusy(true)
    try {
      const r = await markNoticeSent(n, { workspaceId, logOwner: me, today, known: [record] })
      onSaved(r.saved)
      const undo = async () => onSaved(await r.undo())
      rememberUndo(`${name} ${label}`, undo)
      showToast(done, { label: '되돌리기', onClick: () => void undo().then(() => showToast('되돌렸어요'), () => showToast('되돌리지 못했어요 — 다시 눌러 주세요')) })
      onClose()
    } catch (cause) {
      showToast(errorText(cause, '저장하지 못했어요 — 글은 그대로예요. 다시 눌러 주세요'))
      setBusy(false)
    }
  }
  const gone = slots.some((s) => s.date < today || (s.date === today && s.at <= nowMin))
  const twice = slots.some((s, i) => slots.findIndex((x) => sameSlot(x, s)) !== i)

  /* 고르신 때 */
  const [sure, setSure] = useState<Slot | null>(null)
  const [own, setOwn] = useState<Slot | null>(null)
  const [set, setSet] = useState<{ slot: Slot; kind: SlotKind } | null>(null)
  const [okText, setOkText] = useState('')
  const ahead = heldWord(record, today)
  const pick = async (slot: Slot) => {
    if (busy) return
    // 이미 적힌 것이 있으면 한 번 보여 주고 다시 누르게
    if (ahead && !(sure && sameSlot(sure, slot))) return setSure(slot)
    setBusy(true)
    try {
      let was: ClientOpsRecord | null = null
      let elsewhere = false
      const saved = await editClient(workspaceId, record.id, (fresh) => {
        // 창을 연 사이 다른 곳에서 약속이 적혔다 — 덮지 않고 그것을 보여 준 뒤 사람이 다시 누른다
        elsewhere = heldWord(fresh, today) !== ahead
        if (elsewhere) return null
        was = fresh
        return withSlotPicked(fresh, asked, asked?.kind ?? kind, slot, nowIso())
      })
      if (elsewhere) {
        onSaved(saved)
        setSure(heldWord(saved, today) ? slot : null)
        showToast('그사이 다음 약속이 바뀌었어요 — 지금 적힌 약속을 보고 다시 눌러 주세요')
        return
      }
      const from = was as ClientOpsRecord | null
      onSaved(saved)
      setSet({ slot, kind: asked?.kind ?? kind })
      setOkText(slotSetText(saved, asked?.kind ?? kind, slot, sender))
      setTook(false)
      setView('ok')
      if (from) {
        const undo = async () => {
          onSaved(await editClient(workspaceId, record.id, (now) => undoEdits(from, saved, now)))
          onClose()
        }
        rememberUndo(`${name} 다음 약속 ${slotText(slot)}`, undo)
        showToast(`다음 약속으로 적었어요 — ${slotText(slot)}`, { label: '되돌리기', onClick: () => void undo().then(() => showToast('되돌렸어요'), () => showToast('되돌리지 못했어요 — 다시 눌러 주세요')) })
      }
    } catch (cause) {
      showToast(errorText(cause, '저장하지 못했어요 — 다시 눌러 주세요'))
    } finally {
      setBusy(false)
    }
  }
  const stop = async () => {
    if (busy || !asked) return
    setBusy(true)
    try {
      onSaved(await editClient(workspaceId, record.id, (fresh) => withSlotsClosed(fresh, asked.id, 'no', nowIso())))
      showToast('그만 기다리기로 했어요 — 언제든 다시 여쭐 수 있어요')
      onClose()
    } catch (cause) {
      showToast(errorText(cause, '저장하지 못했어요 — 다시 눌러 주세요'))
      setBusy(false)
    }
  }

  const timeField = (slot: Slot, put: (s: Slot) => void, id: string) => {
    const t = slotTime(slot.at)
    return (
      <div className="flex flex-wrap gap-2">
        <DayInput value={slot.date} min={today} onDay={(date) => put({ ...slot, date })} aria-label="날짜" className={`${box} min-w-0 flex-1 basis-36`} data-testid={`${id}-day`} />
        <select value={t} onChange={(e) => put({ ...slot, at: minOf(e.target.value) })} aria-label="시각" className={`${box} min-w-0 flex-1 basis-28`} data-testid={`${id}-time`}>
          {!NEXT_TIME_OPTIONS.includes(t) && <option value={t}>{t}</option>}
          {NEXT_TIME_OPTIONS.map((x) => (
            <option key={x} value={x}>
              {x}
            </option>
          ))}
        </select>
      </div>
    )
  }
  const clash = (s: Slot, k: SlotKind) => (world ? clashOf(s, k, world, record.id) : '')

  const title = view === 'ok' ? '이 날로 적었어요' : view === 'wait' ? '어느 때를 고르셨나요?' : again ? '다시 여쭙기' : '만날 날 여쭙기'
  const letterFoot = (t: string, send: () => void, can: boolean, closeWord: string) => (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant={took ? 'secondary' : 'primary'} onClick={() => void copy(t)} disabled={!can} data-testid="slots-copy">
        <Copy aria-hidden="true" className="size-4" /> {took ? '다시 복사' : '글 복사'}
      </Button>
      <SmsButton phone={record.contactPhone} text={t} name={name} onOpen={() => setTook(true)} testId="slots-sms" />
      <Button variant={took ? 'primary' : 'secondary'} onClick={send} disabled={busy || !can} data-testid="slots-sent">
        <Check aria-hidden="true" className="size-4" /> {busy ? '적는 중…' : '보냈어요'}
      </Button>
      <button type="button" onClick={close} className="tap t-sub min-h-10 px-2 font-semibold text-slate-600 hover:underline" data-testid="slots-close">
        {closeWord}
      </button>
    </div>
  )

  return (
    <BottomSheet
      title={title}
      onClose={close}
      footer={
        view === 'ok' && set
          ? letterFoot(okText, () => void mark(slotSetNotice(record, set.slot, okText, today), '약속 확인 글 보냄', `${name} — 보낸 것으로 적었어요`), !!okText.trim(), '안 보내고 닫기')
          : view === 'ask' && slots.length > 0
            ? letterFoot(text, () => void mark(slotsNotice(record, kind, slots, text, today), '만날 날 여쭘', '보낸 것으로 적었어요 — 답이 오면 이 업체 [다음 약속] 에서 고르신 때를 누르세요'), !stale && !twice && !gone && !!text.trim(), leave ? '그래도 닫기' : '닫기')
            : undefined
      }
    >
      <div className="flex flex-col gap-4" data-testid="ask-slots" data-view={view} data-client={record.id}>
        {view === 'wait' && asked && (
          <>
            <p className="t-sub break-keep text-slate-600">
              {name} — {relativeDay(asked.last, today) === '오늘' ? '오늘 여쭸어요' : `${Number(asked.last.slice(5, 7))}/${Number(asked.last.slice(8))}에 여쭸어요`}. 고르신 때를 누르면 다음 약속이 돼요.
            </p>
            <ul className="flex flex-col gap-2">
              {slotRows(asked, today, nowMin).map(({ no, slot, past }) => {
                const why = past ? '' : clash(slot, asked.kind)
                const asking = !!sure && sameSlot(sure, slot)
                return (
                  <li key={no} className="flex flex-col gap-1">
                    <button type="button" disabled={past || busy} onClick={() => void pick(slot)} data-testid="slots-pick" data-no={no} className={`tap t-body flex min-h-12 w-full items-center gap-2 rounded-(--radius-control) border px-3.5 text-left font-semibold ${asking ? 'border-brand-500 text-brand-800' : 'border-slate-300 text-slate-900'} disabled:text-slate-400`}>
                      <span className="text-slate-500">{no}</span>
                      <span className="min-w-0 flex-1">{slotText(slot)}</span>
                      <span className="t-sub font-semibold text-brand-700">{past ? <span className="text-slate-500">지난 때</span> : asking ? '한 번 더' : '이 때로'}</span>
                    </button>
                    {asking && (
                      <p role="status" className="t-sub break-keep text-rose-700" data-testid="slots-sure">
                        적어 둔 것({ahead})을 이 날로 바꿔요 — 맞으면 한 번 더 눌러 주세요
                      </p>
                    )}
                    {why && <p className="t-sub break-keep text-rose-700">{why}</p>}
                  </li>
                )
              })}
            </ul>
            {own ? (
              <div className="flex flex-col gap-2 rounded-(--radius-control) border border-slate-200 bg-white p-3" data-testid="slots-own">
                {timeField(own, setOwn, 'slots-own')}
                {clash(own, asked.kind) && <p className="t-sub break-keep text-rose-700">{clash(own, asked.kind)}</p>}
                {sure && sameSlot(sure, own) && <p className="t-sub break-keep text-rose-700">적어 둔 것({ahead})을 이 날로 바꿔요 — 맞으면 한 번 더 눌러 주세요</p>}
                <Button variant="primary" onClick={() => void pick(own)} disabled={busy || own.date < today} data-testid="slots-own-save" className="self-start">
                  이 날로 적기
                </Button>
              </div>
            ) : (
              <button type="button" onClick={() => setOwn({ date: asked.slots.find((s) => s.date >= today)?.date ?? today, at: 600 })} className="tap t-sub min-h-10 self-start font-semibold text-brand-700 hover:underline" data-testid="slots-own-open">
                다른 날로 정했어요
              </button>
            )}
            <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-slate-100 pt-2">
              <button
                type="button"
                onClick={() => {
                  setAgain(!asked.settled)
                  setView('ask')
                }}
                className="tap t-sub min-h-10 font-semibold text-brand-700 hover:underline"
                data-testid="slots-again"
              >
                다시 여쭙기
              </button>
              <button type="button" onClick={() => void stop()} disabled={busy} className="tap t-sub min-h-10 font-semibold text-slate-600 hover:underline" data-testid="slots-stop">
                그만 기다리기
              </button>
            </div>
          </>
        )}

        {view === 'ask' && (
          <>
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="무엇으로">
              {SLOT_KINDS.map((k) => (
                <button key={k.key} type="button" role="radio" aria-checked={kind === k.key} onClick={() => reKind(k.key)} data-testid="slots-kind" data-kind={k.key} className={`tap t-sub min-h-10 rounded-full border px-3.5 font-semibold ${kind === k.key ? 'border-brand-500 text-brand-800' : 'border-slate-300 text-slate-700'}`}>
                  {k.label}
                </button>
              ))}
            </div>
            {swap && hand !== null && (
              <p role="status" className="t-sub break-keep text-rose-700" data-testid="slots-swap">
                고친 글이 새 글로 바뀌어요 — 맞으면 한 번 더 눌러 주세요
              </p>
            )}
            {missed ? (
              <div className="flex flex-wrap items-center gap-3 rounded-(--radius-control) border border-slate-200 bg-white p-3" role="alert" data-testid="slots-missed">
                <p className="t-sub min-w-0 flex-1 break-keep text-slate-700">내 일정을 읽지 못해 비어 있는 때를 고를 수 없어요.</p>
                <Button size="sm" variant="secondary" onClick={() => setTick((n) => n + 1)}>
                  다시 읽기
                </Button>
              </div>
            ) : !world ? (
              <p className="t-sub text-slate-600">내 일정을 보고 있어요…</p>
            ) : slots.length === 0 ? (
              <div className="flex flex-col gap-2" data-testid="slots-none">
                <p className="t-sub break-keep text-slate-700">석 주 안에 비어 있는 때를 찾지 못했어요.</p>
                <Button size="sm" variant="secondary" className="self-start" onClick={() => setSlots([{ date: today, at: 600 }])}>
                  직접 고르기
                </Button>
              </div>
            ) : (
              <ul className="flex flex-col divide-y divide-slate-100 rounded-(--radius-control) border border-slate-200 bg-white">
                {slots.map((s, i) => {
                  const why = clash(s, kind)
                  return (
                    <li key={i} className="flex flex-col gap-2 px-3 py-2" data-testid="slots-row" data-slot={`${s.date} ${s.at}`}>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="t-body min-w-0 flex-1 basis-40 font-semibold text-slate-900">
                          <span className="mr-2 text-slate-500">{i + 1}</span>
                          {slotText(s)}
                        </span>
                        <span className="flex items-center gap-3">
                          <button type="button" onClick={() => other(i)} className="tap t-sub min-h-10 font-semibold text-brand-700 hover:underline" data-testid="slots-other">
                            다른 때
                          </button>
                          <button type="button" aria-expanded={fix === i} onClick={() => {
                              // 고치는 동안에는 줄이 움직이지 않는다 — 접을 때 날짜 차례로
                              setSlots(inOrder(slots))
                              setFix(fix === i ? null : i)
                            }} className="tap t-sub min-h-10 font-semibold text-slate-600 hover:underline" data-testid="slots-fix">
                            {fix === i ? '접기' : '고치기'}
                          </button>
                          {slots.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                setSlots(slots.filter((_, k) => k !== i))
                                setFix(null)
                              }}
                              className="tap t-sub min-h-10 font-semibold text-slate-600 hover:underline"
                              data-testid="slots-drop"
                            >
                              빼기
                            </button>
                          )}
                        </span>
                      </div>
                      {fix === i && timeField(s, (n) => setSlots(slots.map((x, k) => (k === i ? n : x))), 'slots-fix')}
                      {why ? (
                        <p className="t-sub break-keep text-rose-700" data-testid="slots-clash">
                          {why}
                        </p>
                      ) : (
                        s.near && (
                          <p className="t-sub break-keep text-slate-600" data-testid="slots-near">
                            그날 근처 {s.near}에 가요 — 나만 보여요
                          </p>
                        )
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
            {world && slots.length > 0 && slots.length < MAX_SLOTS && (
              <button
                type="button"
                onClick={() => {
                  const next = slotChoices(record, kind, world).find((s) => !slots.some((x) => sameSlot(x, s)))
                  if (next) setSlots(inOrder([...slots, next]))
                  else showToast('석 주 안에 비어 있는 다른 때가 없어요')
                }}
                className="tap t-sub min-h-10 self-start font-semibold text-brand-700 hover:underline"
                data-testid="slots-add"
              >
                하나 더
              </button>
            )}
            {slots.length > 0 && (
              <>
                <label className="flex flex-col gap-1">
                  <span className="t-sub font-semibold text-slate-700">말씀드릴 것 (안 적어도 돼요)</span>
                  <input value={about} maxLength={60} disabled={hand !== null} onChange={(e) => { setAbout(e.target.value); setTook(false) }} placeholder="예: 벤처인증 서류 확인" className={`${box} w-full disabled:bg-slate-50 disabled:text-slate-500`} data-testid="slots-about" />
                </label>
                <textarea
                  value={text}
                  onChange={(e) => {
                    setHand(e.target.value)
                    setTook(false)
                    setLeave(false)
                  }}
                  rows={Math.min(14, text.split('\n').length + 2)}
                  aria-label="고객께 드릴 글"
                  data-testid="slots-text"
                  className="t-body w-full rounded-(--radius-control) border border-slate-300 px-3 py-2.5 leading-relaxed text-slate-900"
                />
                {hand !== null && (
                  <p role="status" className={`t-sub break-keep ${stale || leave ? 'text-rose-700' : 'text-slate-600'}`} data-testid="slots-hand">
                    {stale ? '글의 날짜가 위에서 고른 때와 달라요. ' : leave ? '고친 글은 닫으면 사라져요 — 먼저 [글 복사] 를 눌러 주세요. ' : '직접 고친 글이에요. '}
                    <button type="button" onClick={() => { setHand(null); setLeave(false) }} className="tap min-h-10 font-semibold text-brand-700 hover:underline" data-testid="slots-refill">
                      글 다시 채우기
                    </button>
                  </p>
                )}
                {twice && <p className="t-sub text-rose-700">같은 때가 두 번 있어요</p>}
                {gone && (
                  <p className="t-sub text-rose-700" data-testid="slots-gone">
                    이미 지난 때가 있어요 — [다른 때] 를 눌러 바꿔 주세요
                  </p>
                )}
                {offMissed && <p className="t-sub break-keep text-slate-600">일정에 적은 쉬는 날을 읽지 못했어요 — 쉬는 날이 들어 있지 않은지 봐 주세요.</p>}
              </>
            )}
          </>
        )}

        {view === 'ok' && set && (
          <>
            <p className="t-sub break-keep text-slate-600">{name} — 다음 약속에 적었어요. 이렇게 확인해 드리면 서로 헷갈리지 않아요.</p>
            <textarea value={okText} onChange={(e) => { setOkText(e.target.value); setTook(false) }} rows={Math.min(10, okText.split('\n').length + 2)} aria-label="고객께 드릴 확인 글" data-testid="slots-ok-text" className="t-body w-full rounded-(--radius-control) border border-slate-300 px-3 py-2.5 leading-relaxed text-slate-900" />
          </>
        )}
      </div>
    </BottomSheet>
  )
}
