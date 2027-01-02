/**
 * D-1123 빈 칸 한 통으로 여쭙기 — 아직 모르는 회사 정보를 번호로 한 번에 여쭙고, 답장을 붙여 넣으면 칸이 채워진다.
 *
 *  - 처음 보이는 것은 여쭐 것 몇 가지뿐(더 여쭐 것 · 보낼 글은 접힌 채). 보내는 것은 사람이다 — 복사 · 문자 열기 뒤 [보냈어요].
 *  - 보낸 뒤 다시 열면 답장 칸부터. 붙여 넣은 답은 번호마다 나눠 보여 주고, 또렷한 것만 켠 채로 — 헷갈리는 것은 까닭과 함께 끈 채.
 *  - 답장은 이 기기에서만 읽는다(AI 에 보내지 않는다). 주민등록번호 · 비밀번호는 읽기 전에 지운다.
 */
import { useMemo, useRef, useState } from 'react'
import { ChevronDown, Copy } from 'lucide-react'
import type { ClientOpsRecord } from '../../types/clientOps'
import { useCustomerAudience } from '../../config/customerAudience'
import { featureUsable, useEntitlements } from '../../lib/entitlementsStore'
import { nowIso } from '../../lib/appClock'
import { copyText } from '../../lib/copyText'
import { errorText } from '../../lib/errorText'
import { useSessionDraft } from '../../lib/useSessionDraft'
import { editClient } from '../../services/clientOpsService'
import { ASK_MAX, askFactsText, blankAsks, factsNotice, lastFactsAsked, leftAsks, type FactAskKey } from '../../services/askFacts'
import { factHeld, factsMemo, readFactAnswer, readFactsReply, type FactPick, type FactsReply } from '../../services/askFactsRead'
import { saveFactsReply } from '../../services/askFactsSave'
import { askedTopics } from '../../services/askedTopics'
import { buildInsights } from '../../services/clientInsights'
import { markNoticeSent } from '../../services/noticeSend'
import { generateId } from '../../storage/localStore'
import { useSenderLine } from '../layout/useCurrentUser'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { useToast } from '../ui/toastContext'
import { SmsButton } from './SmsButton'

const field = 't-body min-h-11 w-full min-w-0 rounded-(--radius-control) border border-slate-300 bg-white px-3 py-2 text-slate-800 focus:border-brand-500 focus:outline-none'
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`

interface Row extends FactPick {
  on: boolean
  /** 지금 칸에 이미 있는 값 */
  held: string
  firm: boolean
  /** 답장에 답이 있던 줄 — 적는 도중에 줄이 다른 묶음으로 옮겨 가지 않게 나눈 그때로 가른다 */
  came: boolean
}

export function AskFactsSheet({
  record,
  today,
  workspaceId,
  userId,
  onSaved,
  onPicks,
  onClose,
}: {
  record: ClientOpsRecord
  today: string
  workspaceId: string | null
  userId: string | null
  onSaved: (record: ClientOpsRecord) => void
  /** 맞춤 추천으로(전문 모듈이 닫힌 계정에는 없다) */
  onPicks?: () => void
  onClose: () => void
}) {
  const { showToast } = useToast()
  const sender = useSenderLine()
  const customer = useCustomerAudience()
  const { ent } = useEntitlements()
  const [busy, setBusy] = useState(false)
  const asked = useMemo(() => lastFactsAsked(record), [record])
  const leftNow = asked ? leftAsks(record, asked, today).length : 0
  const waiting = !!asked && !asked.got && leftNow > 0
  const [view, setView] = useState<'ask' | 'reply' | 'done'>(waiting ? 'reply' : 'ask')
  const asks = useMemo(() => blankAsks(record, today, { basic: customer, topics: askedTopics(record) }), [record, today, customer])
  const [flip, setFlip] = useState<Partial<Record<FactAskKey, boolean>>>({})
  const [took, setTook] = useState(false)
  const isOn = (a: (typeof asks)[number]) => flip[a.key] ?? a.on
  const on = asks.filter(isOn)
  const off = asks.filter((a) => !a.on)
  const first = asks.filter((a) => a.on)
  const [more, setMore] = useState(false)
  const text = askFactsText(record, on, { sender, today })

  const [reply, setReply, forgetReply] = useSessionDraft(`axmvp.draft.facts.${record.id}`, '')
  /** 직접 적은 답 — 창을 닫았다 열어도 남는다(어느 답장을 나눈 뒤에 적었는지 같이) */
  const [hand, setHand, forgetHand] = useSessionDraft(`axmvp.draft.facts-hand.${record.id}`, '')
  const draftId = useRef(generateId())
  const [done, setDone] = useState<{ count: number; kept: number; opened: { label: string; headline: string }[]; left: ReturnType<typeof leftAsks>; next: string[] } | null>(null)
  /** 답장의 번호 차례 — 보낸 그때의 것. 이 창에서 새 글을 복사했거나 여쭌 것이 다 찼으면 지금 켠 것 */
  const order = asked && !took && (!asked.got || leftNow > 0) ? asked.keys : on.map((a) => a.key)
  const labelOf = (key: FactAskKey) => blankAsks({ companyName: '(주)빈칸', customFields: [], shareholderRegister: [] } as unknown as ClientOpsRecord, today).find((a) => a.key === key)?.label ?? key

  const copy = async (t: string) => {
    const ok = await copyText(t)
    if (ok) setTook(true)
    showToast(ok ? '글을 복사했어요 — 카톡 · 문자에 붙여 보내고 [보냈어요] 를 눌러 주세요' : '복사하지 못했어요 — 글을 길게 눌러 복사해 주세요')
  }
  const sent = async () => {
    if (busy || !on.length) return
    setBusy(true)
    try {
      const r = await markNoticeSent(factsNotice(record, on.map((a) => a.key), text, today), { workspaceId, logOwner: userId ?? 'local', today, known: [record] })
      onSaved(r.saved)
      showToast('보낸 것으로 적었어요 — 답장이 오면 이 창에 그대로 붙여 넣으세요', {
        label: '되돌리기',
        onClick: () => {
          void (async () => {
            try {
              onSaved(await r.undo())
              showToast('되돌렸어요')
            } catch {
              showToast('되돌리지 못했어요 — 다시 눌러 주세요')
            }
          })()
        },
      })
      onClose()
    } catch (cause) {
      showToast(errorText(cause, '저장하지 못했어요 — 다시 눌러 주세요'))
    } finally {
      setBusy(false)
    }
  }

  const [againTook, setAgainTook] = useState(false)
  /** 남은 것을 다시 여쭸다 — 같은 번호로 다시 기다린다 */
  const sentAgain = async () => {
    if (busy || !asked || !done) return
    setBusy(true)
    try {
      await markNoticeSent(factsNotice(record, asked.keys, askFactsText(record, done.left, { sender, today, again: true }), today, asked), { workspaceId, logOwner: userId ?? 'local', today, known: [record] })
      onSaved(await editClient(workspaceId, record.id, (fresh) => ({ ...fresh, decided: { ...(fresh.decided ?? {}), [`got:${asked.id}`]: { a: 'no' as const, at: nowIso() } } })))
      showToast('보낸 것으로 적었어요 — 답장이 오면 이 창에 그대로 붙여 넣으세요')
      onClose()
    } catch (cause) {
      showToast(errorText(cause, '저장하지 못했어요 — 다시 눌러 주세요'))
    } finally {
      setBusy(false)
    }
  }

  const rowOf = (p: FactPick): Row => {
    const held = factHeld(record, p.key)
    return { ...p, held: held?.text ?? '', firm: !!held?.firm, came: !!p.said, on: p.sure && !!p.value && !held }
  }
  const handOf = (): { reply: string; said: Partial<Record<FactAskKey, string>> } => {
    try {
      const v = JSON.parse(hand || '{}') as { reply?: string; said?: Partial<Record<FactAskKey, string>> }
      return { reply: v.reply ?? '', said: v.said ?? {} }
    } catch {
      return { reply: '', said: {} }
    }
  }
  const divided = (): { split: FactsReply; rows: Row[] } => {
    const r = readFactsReply(reply, { keys: order }, record, today)
    const mine = handOf()
    // 답이 없는 번호도 빈 줄로 — 전화로 들은 것을 여기에 바로 적을 수 있게
    const rows = order.map((key, i): Row => {
      const hit = r.picks.find((p) => p.key === key)
      const typed = mine.said[key]
      if (typed !== undefined && (!hit || mine.reply === reply)) return { ...rowOf({ key, no: i + 1, label: labelOf(key), ...readFactAnswer(key, typed, today), said: typed }), came: !!hit }
      return rowOf(hit ?? { key, no: i + 1, label: labelOf(key), said: '', value: '', show: '', sure: false, note: '' })
    })
    return { split: r, rows }
  }
  // 직접 적던 것이 있으면 그 자리로 연다
  const [first0] = useState(() => (waiting && Object.values(handOf().said).some((v) => v?.trim()) ? divided() : null))
  const [split, setSplit] = useState<FactsReply | null>(first0?.split ?? null)
  const [rows, setRows] = useState<Row[]>(first0?.rows ?? [])
  const divide = () => {
    const r = divided()
    setSplit(r.split)
    setRows(r.rows)
  }
  const type = (key: FactAskKey, said: string) => {
    const mine = handOf()
    setHand(JSON.stringify({ reply, said: { ...(mine.reply === reply ? mine.said : {}), [key]: said } }))
    setRows((cur) =>
      cur.map((r) => {
        if (r.key !== key) return r
        const read = readFactAnswer(key, said, today)
        return { ...r, ...read, said, on: read.sure && !!read.value && !r.firm && !r.held }
      }),
    )
  }
  const chosen = rows.filter((r) => r.on && r.value)
  const answered = rows.filter((r) => r.said.trim())
  const came = rows.filter((r) => r.came)
  const empty = rows.filter((r) => !r.came)
  const [openEmpty, setOpenEmpty] = useState(false)

  const save = async () => {
    if (busy || !split) return
    setBusy(true)
    try {
      // 사람이 고쳐 적은 줄까지 — 일기에는 적힌 그대로
      const memo = factsMemo({ ...split, none: split.none && !answered.length, picks: answered }, reply)
      const r = await saveFactsReply({ workspaceId, userId, clientId: record.id, picks: chosen, memo, ...(asked && !asked.got ? { askedId: asked.id } : {}), today, at: nowIso(), draftId: draftId.current })
      onSaved(r.record)
      forgetHand()
      const usable = (key: string) => key !== 'grants' && featureUsable(ent, key)
      const was = new Map(customer ? [] : buildInsights(r.before, today, [], usable).map((i) => [i.key, `${i.tone}|${i.headline}`]))
      const opened = customer ? [] : buildInsights(r.record, today, [], usable).filter((i) => !i.quiet && i.tone !== 'need' && !/(?:알면|넣으면)/.test(i.headline) && was.get(i.key) !== `${i.tone}|${i.headline}`)
      setDone({ count: chosen.length - r.kept, kept: r.kept, opened: opened.slice(0, 4).map((i) => ({ label: i.label, headline: i.headline })), left: asked && !asked.got ? leftAsks(r.record, asked, today) : [], next: blankAsks(r.record, today, { basic: customer, topics: askedTopics(r.record) }).filter((a) => a.on && !order.includes(a.key)).map((a) => a.label) })
      forgetReply()
      draftId.current = generateId()
      setView('done')
      showToast('답장을 적었어요', {
        label: '되돌리기',
        onClick: () => {
          void (async () => {
            try {
              const back = await r.undo()
              onSaved(back.record)
              showToast(back.left ? '업체 기록은 되돌렸어요 — 업무 일기의 답장 한 줄은 남아 있어요' : '되돌렸어요')
              setReply(reply)
              setView('reply')
            } catch (cause) {
              showToast(errorText(cause, '되돌리지 못했어요 — 다시 눌러 주세요'))
            }
          })()
        },
      })
    } catch (cause) {
      showToast(errorText(cause, '저장하지 못했어요 — 적은 것은 그대로 있어요. 다시 눌러 주세요'))
    } finally {
      setBusy(false)
    }
  }

  const askRow = (a: (typeof asks)[number]) => (
    <li key={a.key}>
      <label className="tap flex min-h-11 cursor-pointer items-center gap-2.5 py-1.5" data-testid="facts-ask" data-key={a.key} data-on={isOn(a) ? '1' : '0'}>
        <input
          type="checkbox"
          checked={isOn(a)}
          disabled={!isOn(a) && on.length >= ASK_MAX}
          onChange={() => {
            setFlip((c) => ({ ...c, [a.key]: !isOn(a) }))
            setTook(false)
          }}
          className="size-5 shrink-0 accent-brand-600"
        />
        <span className="min-w-0">
          <span className={`t-body block break-keep ${isOn(a) ? 'font-semibold text-slate-900' : 'text-slate-600'}`}>{a.label}</span>
          <span className="t-meta block break-keep text-slate-500">{a.why}</span>
        </span>
      </label>
    </li>
  )
  const inputRow = (r: Row) => (
    <li key={r.key} className="flex flex-col gap-1.5 border-b border-slate-100 py-2.5 last:border-b-0" data-testid="facts-row" data-key={r.key} data-on={r.on ? '1' : '0'} data-value={r.value}>
      <label className="tap flex min-h-10 cursor-pointer items-center gap-2.5">
        <input type="checkbox" checked={r.on} disabled={!r.value || r.firm} onChange={() => setRows((cur) => cur.map((x) => (x.key === r.key ? { ...x, on: !x.on } : x)))} className="size-5 shrink-0 accent-brand-600" aria-label={`${r.label} 넣기`} />
        <span className="t-body min-w-0 break-keep text-slate-800 [overflow-wrap:anywhere]">
          {r.no}. {r.label}
          {r.show && <b className={`ml-1.5 font-semibold ${r.on ? 'text-slate-900' : 'text-slate-600'}`}>{r.show}</b>}
        </span>
      </label>
      {r.firm ? (
        <p className="t-sub pl-7.5 break-keep text-slate-600">서류로 확인된 값({r.held})이 있어 그대로 두어요</p>
      ) : (
        <>
          <input value={r.said} onChange={(e) => type(r.key, e.target.value)} placeholder="들은 답을 적어 주세요" aria-label={`${r.label} 답`} className={`${field} ml-7.5 max-w-[calc(100%-1.875rem)]`} data-testid="facts-said" />
          {(r.note || r.held) && (
            <p className="t-sub pl-7.5 break-keep text-slate-600" data-testid="facts-note">
              {[r.held ? `지금 적힌 값 ${r.held}` : '', r.note].filter(Boolean).join(' · ')}
            </p>
          )}
        </>
      )}
    </li>
  )

  const footer =
    view === 'ask' ? (
      on.length > 0 ? (
        <div className="flex flex-wrap justify-end gap-2">
          <SmsButton phone={record.contactPhone} text={text} name={record.companyName} onOpen={() => setTook(true)} testId="facts-sms" />
          <Button variant={took ? 'secondary' : 'primary'} onClick={() => void copy(text)} disabled={busy} data-testid="facts-copy">
            <Copy aria-hidden="true" className="size-4" /> 글 복사
          </Button>
          <Button variant={took ? 'primary' : 'secondary'} onClick={() => void sent()} disabled={busy} data-testid="facts-sent">
            {busy ? '적는 중…' : '보냈어요'}
          </Button>
        </div>
      ) : undefined
    ) : view === 'reply' ? (
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" disabled={busy} onClick={() => setView('ask')} data-testid="facts-again">
          새로 여쭙기
        </Button>
        {split ? (
          <Button variant="primary" onClick={() => void save()} disabled={busy || (!answered.length && !(split.none && reply.trim()))} data-testid="facts-save">
            {busy ? '넣는 중…' : chosen.length ? `회사 정보에 ${chosen.length}가지 넣기` : '메모로만 남기기'}
          </Button>
        ) : (
          <Button variant="primary" onClick={divide} disabled={busy || !reply.trim()} data-testid="facts-split">
            나눠 담기
          </Button>
        )}
      </div>
    ) : (
      <div className="flex flex-wrap justify-end gap-2">
        {onPicks && !customer && done && done.opened.length > 0 && (
          <Button variant="primary" onClick={onPicks} data-testid="facts-picks">
            맞춤 추천 보기
          </Button>
        )}
        <Button variant={onPicks && !customer && done?.opened.length ? 'secondary' : 'primary'} onClick={onClose} data-testid="facts-close">
          닫기
        </Button>
      </div>
    )

  return (
    <Modal
      open
      size="md"
      title={view === 'ask' ? '회사 정보 여쭙기' : view === 'reply' ? '답장 넣기' : '회사 정보를 채웠어요'}
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={footer}
    >
      {view === 'ask' && (
        <div className="flex flex-col gap-3" data-testid="facts-ask-view">
          {asks.length === 0 ? (
            <p className="t-body break-keep text-slate-800">여쭐 빈 칸이 없어요 — 회사 정보가 다 채워져 있어요.</p>
          ) : (
            <>
              <p className="t-sub break-keep text-slate-600">모르는 것만 골라 번호로 한 번에 여쭤요.</p>
              {first.length > 0 && <ul>{first.map(askRow)}</ul>}
              {off.length > 0 && (
                <div>
                  <button type="button" aria-expanded={more} onClick={() => setMore((v) => !v)} className="tap t-sub flex min-h-10 items-center gap-1 font-semibold text-slate-700 hover:underline" data-testid="facts-more">
                    <ChevronDown aria-hidden="true" className={`size-4 ${more ? 'rotate-180' : ''}`} /> 더 여쭐 것 {off.length}
                  </button>
                  {more && <ul>{off.map(askRow)}</ul>}
                </div>
              )}
              {on.length > 0 && (
                <details className="rounded-(--radius-control) border border-slate-200 bg-white px-3 py-2">
                  <summary className="sum-chev t-sub cursor-pointer font-semibold text-slate-800" data-testid="facts-letter-open">
                    보낼 글 보기
                  </summary>
                  <p className="t-sub mt-2 break-keep whitespace-pre-wrap text-slate-800 [overflow-wrap:anywhere]" data-testid="facts-letter">
                    {text}
                  </p>
                </details>
              )}
              <button type="button" onClick={() => setView('reply')} className="tap t-sub inline-flex min-h-10 items-center self-start font-semibold text-brand-700 hover:underline" data-testid="facts-to-reply">
                받은 답장 넣기
              </button>
            </>
          )}
        </div>
      )}
      {view === 'reply' && (
        <div className="flex flex-col gap-3" data-testid="facts-reply-view">
          <p className="t-sub break-keep text-slate-600">{asked && order === asked.keys ? `${md(asked.last)}에 여쭌 ${asked.keys.length}가지의 답장을 그대로 붙여 넣으세요.` : '답장을 그대로 붙여 넣으세요 — 번호마다 나눠 담아요.'}</p>
          {!split && order.length > 0 && <p className="t-sub break-keep text-slate-600" data-testid="facts-order">{order.map((k, i) => `${i + 1} ${labelOf(k)}`).join(' · ')}</p>}
          <textarea
            value={reply}
            onChange={(e) => {
              setReply(e.target.value)
              setSplit(null)
              setRows([])
            }}
            rows={split ? 3 : 6}
            placeholder={'1. 123-45-67890\n2. 2019년 3월 2일\n3. 12명'}
            aria-label="받은 답장"
            className={field}
            data-testid="facts-reply"
          />
          {!split && (
            <button
              type="button"
              onClick={divide}
              className="tap t-sub inline-flex min-h-10 items-center self-start font-semibold text-brand-700 hover:underline"
              data-testid="facts-by-hand"
            >
              전화로 들었어요 — 직접 적기
            </button>
          )}
          {split && (
            <>
              {split.none && reply.trim() !== '' && <p className="t-sub break-keep text-slate-700">번호마다 나누지 못했어요 — 아래 칸에 옮겨 적어 주세요. 답장은 메모에 그대로 남아요.</p>}
              {split.unsure && !split.none && <p className="t-sub break-keep text-slate-700">번호가 또렷하지 않아 모두 꺼 두었어요 — 맞는 것만 켜 주세요.</p>}
              {split.after && <p className="t-sub break-keep text-slate-700 [overflow-wrap:anywhere]" data-testid="facts-after">뒤에 덧붙이신 말이 있어 모두 꺼 두었어요 — ‘{split.after.slice(0, 120)}’</p>}
              {came.length > 0 && <ul data-testid="facts-rows">{came.map(inputRow)}</ul>}
              {empty.length > 0 && (
                <div>
                  <button type="button" aria-expanded={openEmpty || !came.length} onClick={() => setOpenEmpty((v) => !v)} className="tap t-sub flex min-h-10 items-center gap-1 font-semibold text-slate-700 hover:underline" data-testid="facts-empty">
                    <ChevronDown aria-hidden="true" className={`size-4 ${openEmpty || !came.length ? 'rotate-180' : ''}`} /> 답이 없는 것 {empty.length}
                  </button>
                  {(openEmpty || !came.length) && <ul>{empty.map(inputRow)}</ul>}
                </div>
              )}
            </>
          )}
        </div>
      )}
      {view === 'done' && done && (
        <div className="flex flex-col gap-3" data-testid="facts-done">
          <p className="t-body break-keep text-slate-900">{done.count ? `${done.count}가지를 회사 정보에 넣었어요.` : '답장을 업무 일기에 남겼어요.'}</p>
          {done.kept > 0 && <p className="t-sub break-keep text-slate-700">{done.kept}가지는 그 사이 먼저 적힌 값이 있어 그대로 두었어요.</p>}
          {done.opened.length > 0 && (
            <div>
              <h3 className="t-card font-semibold text-slate-900">이제 볼 수 있는 것</h3>
              <ul className="mt-1 flex flex-col gap-1.5" data-testid="facts-opened">
                {done.opened.map((o) => (
                  <li key={o.label} className="t-sub break-keep text-slate-800 [overflow-wrap:anywhere]">
                    <b className="font-semibold">{o.label}</b> — {o.headline}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {done.next.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-3" data-testid="facts-next">
              <p className="t-sub break-keep text-slate-700">하나 더 알면 좋은 것 — {done.next.slice(0, 3).join(' · ')}</p>
              <button
                type="button"
                onClick={() => {
                  setSplit(null)
                  setRows([])
                  setFlip({})
                  setTook(false)
                  setView('ask')
                }}
                className="tap t-sub inline-flex min-h-10 items-center font-semibold text-brand-700 hover:underline"
              >
                여쭐 글 만들기
              </button>
            </div>
          )}
          {done.left.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-3">
              <p className="t-sub break-keep text-slate-700">아직 모르는 것 {done.left.length}가지 — {done.left.slice(0, 3).map((l) => l.label).join(' · ')}</p>
              <button type="button" onClick={() => void copyText(askFactsText(record, done.left, { sender, today, again: true })).then((ok) => (ok && setAgainTook(true), showToast(ok ? '다시 여쭤볼 글을 복사했어요 — 번호는 처음 그대로예요' : '복사하지 못했어요')))} className="tap t-sub inline-flex min-h-10 items-center font-semibold text-brand-700 hover:underline" data-testid="facts-left-copy">
                다시 여쭤볼 글 복사
              </button>
              {againTook && (
                <button type="button" disabled={busy} onClick={() => void sentAgain()} className="tap t-sub inline-flex min-h-10 items-center font-semibold text-brand-700 hover:underline" data-testid="facts-left-sent">
                  보냈어요
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}
