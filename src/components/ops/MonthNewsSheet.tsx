/**
 * D-1021 이번 달 한 일 알리기 — ① 넣을 것 고르기 → ② 글 보기. 매달 비용을 내는 고객에게 카톡 한 통(또는 종이 한 장).
 *
 *  - 줄은 기록에서 뽑는다(services/monthNews). 내부 글(내가 끝낸 할 일 · 다음 할 일)은 '더 넣을 수 있는 것' 에 꺼 둔 채.
 *  - 고친 글 · 켜고 끈 것 · 직접 적은 줄은 닫아도 이 탭에 남는다(보내면 지운다).
 *  - D-1054 ym = 'now' 면 '지금 어디까지'(달을 고르지 않는다 · 매달 받지 않는 고객도).
 *  - 보내는 것은 사람이다 — [문구 복사] · [인쇄] 뒤 [보냈어요] 로 적는다(보낼 안내와 같은 저장 · 되돌리기).
 */
import { SmsButton } from './SmsButton'
import { useContext, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronRight, Copy, Pencil, Plus, Printer, X } from 'lucide-react'
import type { ClientOpsRecord } from '../../types/clientOps'
import type { JournalEntry } from '../../types/bridge'
import { AuthContext } from '../../auth/authContext'
import { listJournal } from '../../services/journalService'
import { addYm, ymOfDay } from '../../services/monthlyFee'
import { markNoticeSent } from '../../services/noticeSend'
import { NEWS_LINE_MAX, buildMonthNews, isNowNews, monthWord, newsKey, newsName, newsNotice, newsOlder, newsSections, newsText, newsTitle, newsTold, tidyLine, type NewsGroup, type NewsLine } from '../../services/monthNews'
import { useBrandProfile } from '../../services/brandProfile'
import { errorText } from '../../lib/errorText'
import { josa } from '../../lib/josa'
import { copyText } from '../../lib/copyText'
import { useSenderLine } from '../layout/useCurrentUser'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { BottomSheet } from '../ui/primitives'
import { useToast } from '../ui/toastContext'
import { useSubsidyBook } from './useSubsidyBook'

interface Draft {
  on: Record<string, boolean>
  text: Record<string, string>
  own: { id: string; group: NewsGroup; text: string }[]
  /** D-1057 켜고 끄거나 고칠 때 보던 글 — 바탕 글이 바뀌었으면(다음 걸음으로 넘어감) 그때 고른 것은 버리고 처음 값으로 묻는다 */
  seen?: Record<string, string>
  /** [넣기] 를 누르기 전의 글 */
  typed?: string
}
const EMPTY: Draft = { on: {}, text: {}, own: [] }
const draftKey = (id: string, ym: string) => `axmvp.draft.news.${id}.${ym}`
function readDraft(id: string, ym: string): Draft {
  try {
    const v = JSON.parse(sessionStorage.getItem(draftKey(id, ym)) ?? 'null') as Draft | null
    return v && v.on && v.text && Array.isArray(v.own) ? v : EMPTY
  } catch {
    return EMPTY
  }
}
function writeDraft(id: string, ym: string, d: Draft | null) {
  try {
    if (d) sessionStorage.setItem(draftKey(id, ym), JSON.stringify(d))
    else sessionStorage.removeItem(draftKey(id, ym))
  } catch {
    /* 저장 공간이 없어도 창은 돈다 */
  }
}
const inputClass = 't-body min-h-10 w-full min-w-0 rounded-(--radius-control) border border-slate-300 bg-white px-3 py-2 text-slate-800 focus:border-brand-500 focus:outline-none'
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`

/** 고를 수 있는 한 줄 — 체크 · 글 · [고치기] */
function PickRow({ line, on, onToggle, onText, onDrop }: { line: NewsLine; on: boolean; onToggle: () => void; onText: (t: string) => void; onDrop?: () => void }) {
  const [edit, setEdit] = useState<string | null>(null)
  const done = () => {
    if (edit !== null && tidyLine(edit)) onText(tidyLine(edit))
    setEdit(null)
  }
  return (
    <li className="flex items-center gap-1" data-testid="news-line" data-id={line.id} data-on={on ? '1' : '0'}>
      {edit === null ? (
        <label className="tap flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2.5">
          <input type="checkbox" checked={on} onChange={onToggle} className="size-5 shrink-0 accent-brand-600" />
          <span className={`t-body min-w-0 break-keep [overflow-wrap:anywhere] ${on ? 'text-slate-900' : 'text-slate-600'}`}>{line.text}</span>
        </label>
      ) : (
        <input
          autoFocus
          value={edit}
          maxLength={NEWS_LINE_MAX}
          aria-label="글 고치기"
          onChange={(e) => setEdit(e.target.value)}
          onBlur={done}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) done()
          }}
          className={inputClass}
          data-testid="news-line-input"
        />
      )}
      <button type="button" aria-label={`${line.text} 고치기`} onClick={() => (edit === null ? setEdit(line.text) : done())} className="tap flex size-10 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-50" data-testid="news-line-edit">
        {edit === null ? <Pencil aria-hidden="true" className="size-4" /> : <Check aria-hidden="true" className="size-4" />}
      </button>
      {onDrop && (
        <button type="button" aria-label={`${line.text} 지우기`} onClick={onDrop} className="tap flex size-10 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-50">
          <X aria-hidden="true" className="size-4" />
        </button>
      )}
    </li>
  )
}

function NewsPaper({ company, ym, lines, sender, today }: { company: string; ym: string; lines: readonly NewsLine[]; sender: { line: string; phone: string }; today: string }) {
  return (
    <article className="px-8 py-6">
      <header className="flex flex-wrap items-end justify-between gap-2 border-b-2 border-brand-700 pb-2">
        <h2 className="min-w-0 text-[1.5rem] font-bold break-keep text-slate-900 [overflow-wrap:anywhere]">
          {company} {newsName(ym)}
        </h2>
        <p className="text-[0.875rem] text-slate-600">{`${today.slice(0, 4)}. ${Number(today.slice(5, 7))}. ${Number(today.slice(8, 10))}.`}</p>
      </header>
      {newsSections(lines, ym).map((s) => (
        <section key={s.group}>
          <h3 className="mt-5 mb-2 border-b border-slate-300 pb-1 text-[1rem] font-bold text-slate-900">{s.title}</h3>
          <ul className="flex flex-col gap-1 pl-5">
            {s.lines.map((l) => (
              <li key={l} className="avoid-break list-disc text-[0.9375rem] break-keep text-slate-800 [overflow-wrap:anywhere]">
                {l}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <footer className="mt-6 border-t border-slate-200 pt-2 text-[0.875rem] font-semibold break-keep text-slate-800">{[sender.line, sender.phone].filter(Boolean).join(' · ')}</footer>
    </article>
  )
}

export function MonthNewsSheet({
  record,
  ym: firstYm,
  today,
  workspaceId,
  onSaved,
  onSkip,
  onClose,
}: {
  record: ClientOpsRecord
  ym: string
  today: string
  workspaceId: string | null
  onSaved: (record: ClientOpsRecord) => void
  /** '이번 달은 넘기기 · 2주 뒤에 다시' — 챙길 때가 된 곳에서 열었을 때만 */
  onSkip?: () => void
  onClose: () => void
}) {
  const { showToast } = useToast()
  const auth = useContext(AuthContext)
  const me = auth?.session?.user.id ?? 'local'
  const sender = useSenderLine()
  const brand = useBrandProfile()
  const subsidy = useSubsidyBook(workspaceId, record.id)
  const [ym, setYm] = useState(firstYm)
  const live = isNowNews(ym)
  const [step, setStep] = useState<1 | 2>(1)
  const [turn, setTurn] = useState(0)
  const [log, setLog] = useState<{ turn: number; list: JournalEntry[]; failed: boolean } | null>(null)
  useEffect(() => {
    let alive = true
    listJournal(workspaceId)
      .then((list) => alive && setLog({ turn, list, failed: false }))
      .catch(() => alive && setLog({ turn, list: [], failed: true }))
    return () => {
      alive = false
    }
  }, [workspaceId, turn])
  // 지난번에 보낸 글 — '앞으로 챙길 일' 이라고 적어 드린 것을 했는지 보며 쓴다
  const [last, setLast] = useState<{ day: string; text: string } | null>(null)
  const [lastOpen, setLastOpen] = useState(false)
  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const m = await import('../../services/outboundLog')
        const hit = (await m.loadSent(workspaceId, me)).find((e) => e.clientId === record.id && e.kind === 'news')
        if (alive && hit) setLast({ day: hit.at, text: hit.text })
      } catch {
        /* 못 읽으면 없는 것으로 — 새 글을 쓰는 데는 지장이 없다 */
      }
    })()
    return () => {
      alive = false
    }
  }, [workspaceId, me, record.id])
  const ready = !!log && log.turn === turn && subsidy.state !== 'loading'

  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const d = drafts[ym] ?? readDraft(record.id, ym)
  const set = (patch: Partial<Draft>) => {
    const next = { ...d, ...patch }
    setDrafts((all) => ({ ...all, [ym]: next }))
    writeDraft(record.id, ym, next)
    setTook(false)
  }
  const news = useMemo(() => buildMonthNews(record, log?.list ?? [], today, ym, subsidy.book), [record, log, today, ym, subsidy.book])
  const baseText = new Map(news.lines.map((l) => [l.id, l.text]))
  const same = (id: string) => d.seen?.[id] === baseText.get(id)
  const all: NewsLine[] = [...news.lines.map((l) => ({ ...l, text: (same(l.id) ? d.text[l.id] : undefined) ?? l.text })), ...d.own.map((o) => ({ ...o, on: true }))]
  const isOn = (l: NewsLine) => (same(l.id) ? d.on[l.id] : undefined) ?? l.on
  /** 이 줄에 고른 것 — 앞서 다른 글에 고른 값은 이어받지 않는다 */
  const pickLine = (id: string, on: boolean, text?: string) => {
    const kept = same(id) ? d.text[id] : undefined
    const { [id]: _old, ...rest } = d.text
    void _old
    const now = text ?? kept
    set({ on: { ...d.on, [id]: on }, text: now === undefined ? rest : { ...rest, [id]: now }, seen: { ...d.seen, [id]: baseText.get(id) ?? '' } })
  }
  const chosen = all.filter(isOn)
  const base = all.filter((l) => l.on)
  const extra = all.filter((l) => !l.on)
  // 켜 둔 줄이 접힌 칸에 숨은 채 나가지 않게 — 손대기 전에는 켜 둔 것이 있으면 펼친다
  const [moreSaid, setMore] = useState<boolean | null>(null)
  const more = moreSaid ?? extra.some(isOn)
  const typed = d.typed ?? ''
  const setTyped = (t: string) => set({ typed: t || undefined })
  const [typedGroup, setTypedGroup] = useState<'did' | 'next'>('did')
  const addOwn = () => {
    const t = tidyLine(typed)
    if (!t) return false
    set({ own: [...d.own, { id: `own:${Date.now().toString(36)}`, group: typedGroup, text: t }], typed: undefined })
    return true
  }
  const text = newsText(record, chosen, ym, sender)
  const sentOn = live ? newsTold(record, true) : (record.notices?.[newsKey(ym)] ?? '')
  const [busy, setBusy] = useState(false)
  /** 복사하거나 인쇄했나 — 그 뒤에야 [보냈어요] 가 앞에 선다 */
  const [took, setTook] = useState(false)
  // [글 보기] 자리에 [보냈어요] 가 온다 — 두 번 누른 것이 '보냈어요' 로 이어지지 않게 반 초 꺼 둔다
  const [settling, setSettling] = useState(false)
  useEffect(() => {
    if (!settling) return
    const t = window.setTimeout(() => setSettling(false), 500)
    return () => window.clearTimeout(t)
  }, [settling])

  const copy = async () => {
    const ok = await copyText(text)
    if (ok) setTook(true)
    showToast(ok ? '문구를 복사했어요 — 카톡 · 문자에 붙여 보내고 [보냈어요] 를 눌러 주세요' : '복사하지 못했어요 — 글을 길게 눌러 복사해 주세요')
  }
  const sent = async () => {
    if (busy) return
    setBusy(true)
    try {
      const r = await markNoticeSent(newsNotice(record, chosen, ym, text, today), { workspaceId, logOwner: me, today, known: [record] })
      writeDraft(record.id, ym, null)
      onSaved(r.saved)
      showToast(`${record.companyName} — ${josa(newsName(ym), '을/를')} 보낸 것으로 적었어요`, {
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

  const cur = ymOfDay(today)
  const groups: NewsGroup[] = ['did', 'doing', 'next', 'ask']
  const row = (l: NewsLine) => (
    <PickRow
      key={l.id}
      line={l}
      on={isOn(l)}
      onToggle={() => pickLine(l.id, !isOn(l))}
      onText={(t) => (l.id.startsWith('own:') ? set({ own: d.own.map((o) => (o.id === l.id ? { ...o, text: t } : o)) }) : pickLine(l.id, true, t))}
      onDrop={l.id.startsWith('own:') ? () => set({ own: d.own.filter((o) => o.id !== l.id) }) : undefined}
    />
  )

  return (
    <>
      <Modal
        open
        size="lg"
        title={`${record.companyName} ${newsName(ym)}`}
        onClose={() => {
          if (!busy) onClose()
        }}
        footer={
          step === 1 ? (
            <div className="flex flex-wrap justify-end gap-2">
              {onSkip && ym === firstYm && (
                <Button variant="ghost" onClick={onSkip} data-testid="news-skip">
                  {live ? '2주 뒤에 다시' : '이번 달은 넘기기'}
                </Button>
              )}
              <Button
                variant="primary"
                disabled={!ready || (chosen.length === 0 && !typed.trim())}
                onClick={() => {
                  addOwn()
                  setSettling(true)
                  setStep(2)
                }}
                data-testid="news-next"
              >
                {!ready ? '읽는 중…' : '글 보기'}
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => setStep(1)} disabled={busy} data-testid="news-back">
                고치기
              </Button>
              <Button
                variant="secondary"
                disabled={busy || settling}
                onClick={() => {
                  window.print()
                  setTook(true)
                }}
                data-testid="news-print"
              >
                <Printer aria-hidden="true" className="size-4" /> 인쇄
              </Button>
              {!settling && <SmsButton phone={record.contactPhone} text={text} name={record.companyName} onOpen={() => setTook(true)} testId="news-sms" />}
              <Button variant={took ? 'secondary' : 'primary'} onClick={() => void copy()} disabled={busy || settling} data-testid="news-copy">
                <Copy aria-hidden="true" className="size-4" /> 문구 복사
              </Button>
              <Button variant={took ? 'primary' : 'secondary'} onClick={() => void sent()} disabled={busy || settling} data-testid="news-sent">
                {busy ? '적는 중…' : '보냈어요'}
              </Button>
            </div>
          )
        }
      >
        <div className="flex flex-col gap-4" data-testid="news-sheet" data-step={step} data-ym={ym} data-ready={ready ? '1' : '0'}>
          {step === 1 ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-x-3">
                <p className="t-sub break-keep text-slate-600">{sentOn ? `${md(sentOn)}에 보낸 것으로 적혀 있어요` : '고객에게 보낼 것만 켜 두세요'}</p>
                {!live && (
                  <button type="button" onClick={() => setYm(ym === cur ? addYm(cur, -1) : cur)} className="tap t-sub min-h-10 font-semibold text-brand-700 hover:underline" data-testid="news-month">
                    {ym === cur ? '지난달 것으로' : '이번 달 것으로'}
                  </button>
                )}
              </div>
              {log?.failed && log.turn === turn && (
                <p className="t-sub break-keep text-slate-700" data-testid="news-log-failed">
                  업무 일기를 읽지 못했어요 — 통화 · 만난 날이 빠져 있을 수 있어요.{' '}
                  <button type="button" onClick={() => setTurn((n) => n + 1)} className="tap min-h-10 font-semibold text-brand-700 hover:underline">
                    다시 읽기
                  </button>
                </p>
              )}
              {subsidy.state === 'failed' && <p className="t-sub break-keep text-slate-700">받은 고용지원금은 읽지 못해 뺐어요.</p>}
              {last && (
                <div>
                  <button type="button" aria-expanded={lastOpen} onClick={() => setLastOpen((v) => !v)} className="tap t-sub flex min-h-10 items-center gap-1 font-semibold text-slate-700 hover:underline" data-testid="news-last">
                    <ChevronRight aria-hidden="true" className={`size-4 ${lastOpen ? 'rotate-90' : ''}`} /> 지난번에 보낸 글
                  </button>
                  {lastOpen && <p className="t-sub rounded-(--radius-control) border border-slate-200 bg-white px-3 py-2 break-keep whitespace-pre-wrap text-slate-700">{last.text}</p>}
                </div>
              )}
              {ready &&
                groups.map((g) => {
                  const rows = base.filter((l) => l.group === g)
                  if (!rows.length && (g !== 'did' || (live && base.length > 0))) return null
                  return (
                    <section key={g} data-testid={`news-group-${g}`}>
                      <h3 className="t-card font-semibold text-slate-900">{newsTitle(g, ym, newsOlder(base, ym))}</h3>
                      {rows.length ? <ul>{rows.map(row)}</ul> : <p className="t-sub py-1.5 break-keep text-slate-600" data-testid="news-empty">적어 둔 것이 없어요 — 한 일을 아래에 적어 주세요.</p>}
                    </section>
                  )
                })}
              <div className="flex flex-col gap-1.5">
                <div className="flex gap-1.5" role="group" aria-label="어디에 넣을까요">
                  {(['did', 'next'] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      aria-pressed={typedGroup === g}
                      onClick={() => setTypedGroup(g)}
                      data-testid={`news-own-${g}`}
                      className={`tap t-sub min-h-10 rounded-full border px-3 font-semibold ${typedGroup === g ? 'border-brand-600 text-brand-700' : 'border-slate-300 text-slate-600 hover:border-slate-400'}`}
                    >
                      {g === 'did' ? '한 일' : '앞으로 할 일'}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    value={typed}
                    maxLength={NEWS_LINE_MAX}
                    aria-label="직접 적기"
                    placeholder={typedGroup === 'did' ? '예: 취업규칙 초안 검토' : '예: 정책자금 상담 예약'}
                    onChange={(e) => setTyped(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
                      e.preventDefault()
                      addOwn()
                    }}
                    className={inputClass}
                    data-testid="news-own"
                  />
                  <Button variant="secondary" size="sm" onClick={addOwn} disabled={!typed.trim()} data-testid="news-own-add">
                    <Plus aria-hidden="true" className="size-4" /> 넣기
                  </Button>
                </div>
              </div>
              {ready && extra.length > 0 && (
                <div>
                  <button type="button" aria-expanded={more} onClick={() => setMore(!more)} className="tap t-sub flex min-h-10 items-center gap-1 font-semibold text-slate-700 hover:underline" data-testid="news-more">
                    <ChevronRight aria-hidden="true" className={`size-4 ${more ? 'rotate-90' : ''}`} /> 더 넣을 수 있는 것 {extra.length}
                    {!more && extra.some(isOn) && <span className="text-brand-700">· 켠 것 {extra.filter(isOn).length}</span>}
                  </button>
                  {more &&
                    [...new Set(extra.map((l) => l.why ?? ''))].map((why) => (
                      <section key={why} data-testid="news-extra">
                        <p className="t-meta mt-1 break-keep text-slate-500">{why}</p>
                        <ul>{extra.filter((l) => (l.why ?? '') === why).map(row)}</ul>
                      </section>
                    ))}
                </div>
              )}
            </>
          ) : (
            <p className="t-body rounded-(--radius-control) border border-slate-200 bg-white px-4 py-3 break-keep whitespace-pre-wrap text-slate-800 [overflow-wrap:anywhere]" data-testid="news-text">
              {text}
            </p>
          )}
        </div>
      </Modal>
      {step === 2 &&
        createPortal(
          <div className="print-document print-solo hidden bg-white text-slate-900 print:block" aria-hidden="true">
            <NewsPaper company={record.companyName} ym={ym} lines={chosen} sender={{ line: sender, phone: brand.profile.phone }} today={today} />
          </div>,
          document.body,
        )}
    </>
  )
}

/** 여러 곳이면 목록부터 — 한 곳씩 열어 보내고 돌아온다 */
export function MonthNewsList({ clients, ym, onPick, onClose }: { clients: readonly ClientOpsRecord[]; ym: string; onPick: (r: ClientOpsRecord) => void; onClose: () => void }) {
  return createPortal(
    <BottomSheet title={`${newsName(ym)} 알리기`} onClose={onClose}>
      <div className="flex flex-col gap-2" data-testid="news-list">
        <p className="t-sub break-keep text-slate-600">{!clients.length ? '모두 챙겼어요.' : isNowNews(ym) ? '맡은 일이 진행 중인데 2주 넘게 소식을 전하지 않은 고객이에요.' : `매달 받는 고객에게 ${monthWord(ym)}에 한 일을 보내세요.`}</p>
        <ul className="flex flex-col divide-y divide-slate-200">
          {clients.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => onPick(c)} className="tap flex min-h-12 w-full items-center gap-3 text-left hover:bg-slate-50" data-testid="news-list-row" data-client={c.id}>
                <span className="t-body min-w-0 flex-1 font-semibold break-keep text-slate-900 [overflow-wrap:anywhere]">{c.companyName}</span>
                <span className="t-sub shrink-0 font-semibold text-brand-700">글 만들기</span>
                <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </BottomSheet>,
    document.body,
  )
}
