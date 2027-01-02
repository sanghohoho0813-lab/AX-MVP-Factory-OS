/**
 * D-1104 결산 한 장 — 새 재무제표가 오면 지난해와 나란히. 무엇이 달라졌는지 · 같이 확인할 것 · 종이 · 카톡 글.
 *
 *  - 숫자는 서류에서 읽은 그대로(services/finYears) · 문장은 빼고 나눈 것뿐(services/finCompare) — 되는지 · 얼마 받는지는 쓰지 않는다.
 *  - 고객에게 드릴 줄은 사람이 고른다(끄면 종이 · 카톡 글에서 같이 빠진다). 가지급금 · 잉여금 · 판정이 달라진 것은 '나만 보기' — 종이 · 글에 없다.
 *  - 보내는 것은 사람이다 — [카톡 요약] · [인쇄] 뒤 [보냈어요] 로 적는다(보낼 안내와 같은 저장 · 되돌리기).
 *  - 견줄 해가 없으면 무엇을 올리면 되는지 · 서류함에 있는 결산 서류를 다시 읽는 단추.
 */
import { useContext, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronRight, Copy, Printer, RefreshCw } from 'lucide-react'
import type { ClientOpsRecord } from '../../types/clientOps'
import { AuthContext } from '../../auth/authContext'
import { featureUsable, useEntitlements } from '../../lib/entitlementsStore'
import { useCustomerAudience } from '../../config/customerAudience'
import { buildInsights } from '../../services/clientInsights'
import { editClient } from '../../services/clientOpsService'
import { customerWho } from '../../services/customerWho'
import { buildFinSheet, finKakao, finNotice, finShift, type FinSheet as Sheet } from '../../services/finCompare'
import { finDocsOf, rereadFinDocs } from '../../services/finReread'
import { finYearsOf } from '../../services/finYears'
import { finNoticeKey } from '../../services/finLight'
import { peerFits, peerNote, peerOf, peerPick, type PeerTable } from '../../services/peers'
import { markNoticeSent } from '../../services/noticeSend'
import { nowIso } from '../../lib/appClock'
import { copyText } from '../../lib/copyText'
import { errorText } from '../../lib/errorText'
import { useSenderLine } from '../layout/useCurrentUser'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { ShowPaperButton } from '../ui/ShowPaperButton'
import { useToast } from '../ui/toastContext'
import { PeerBox, PeerRows } from './PeerBox'
import { SmsButton } from './SmsButton'

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`

/** 해마다 숫자 표 — 화면 · 종이가 같이 쓴다 */
function FinTable({ s, paper }: { s: Sheet; paper?: boolean }) {
  const older = s.heads.length > 2
  return (
    <table className={`w-full border-collapse ${paper ? 'text-[0.9375rem]' : 't-sub'}`} data-testid={paper ? undefined : 'fin-table'}>
      <thead>
        <tr className="border-b border-slate-300 text-slate-600">
          <th scope="col" className="py-1.5 pr-2 text-left font-semibold">
            <span className="sr-only">항목</span>
          </th>
          {s.heads.map((h, i) => (
            <th key={h} scope="col" className={`py-1.5 pl-2 text-right font-semibold whitespace-nowrap ${older && i === 0 && !paper ? 'hidden sm:table-cell' : ''}`}>
              {h}
            </th>
          ))}
          <th scope="col" className={`py-1.5 pl-3 text-right font-semibold ${paper ? '' : 'hidden sm:table-cell'}`}>
            달라진 것
          </th>
        </tr>
      </thead>
      <tbody>
        {s.rows.map((r) => (
          <tr key={r.key} className="border-b border-slate-200 align-top" data-testid={paper ? undefined : 'fin-row'} data-key={r.key}>
            <th scope="row" className="py-2 pr-2 text-left font-semibold break-keep text-slate-800">
              {r.label}
            </th>
            {r.cells.map((c, i) => (
              <td key={s.heads[i]} className={`py-2 pl-2 text-right whitespace-nowrap tabular-nums ${i === r.cells.length - 1 ? 'font-semibold text-slate-900' : 'text-slate-600'} ${older && i === 0 && !paper ? 'hidden sm:table-cell' : ''}`}>
                {c || '—'}
                {/* 휴대폰은 달라진 만큼을 아랫줄에 — 금액과 비율을 갈라 좁은 칸에서도 안 넘치게 */}
                {!paper && i === r.cells.length - 1 && r.diff && (
                  <span className="t-meta block font-semibold text-slate-600 sm:hidden">
                    {r.diff.split(/(?=\()/).map((x) => (
                      <span key={x} className="block">
                        {x}
                      </span>
                    ))}
                  </span>
                )}
              </td>
            ))}
            <td className={`py-2 pl-3 text-right tabular-nums break-keep text-slate-700 ${paper ? '' : 'hidden sm:table-cell'}`}>{r.diff || '—'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function FinPaper({ s, peer, sender, today }: { s: Sheet; peer: PeerTable | null; sender: string; today: string }) {
  return (
    <article className="px-8 py-6" data-testid="fin-paper">
      <header className="flex flex-wrap items-end justify-between gap-2 border-b-2 border-brand-700 pb-2">
        <h2 className="min-w-0 text-[1.5rem] font-bold break-keep text-slate-900 [overflow-wrap:anywhere]">
          {s.companyName} {s.years[s.years.length - 1].year}년 결산 비교
        </h2>
        <p className="text-[0.875rem] text-slate-600">{`${today.slice(0, 4)}. ${Number(today.slice(5, 7))}. ${Number(today.slice(8, 10))}.`}</p>
      </header>
      <div className="mt-4">
        <FinTable s={s} paper />
      </div>
      {peer && (
        <section className="avoid-break">
          <h3 className="mt-5 mb-1 text-[1rem] font-bold text-slate-900">{peer.peer.code === 'ALL' ? '중소기업 전체와 나란히' : `같은 업종 중소기업과 나란히 — ${peer.peer.label}`}</h3>
          <PeerRows t={peer} paper />
        </section>
      )}
      {(
        [
          ['달라진 것', s.lines],
          ['같이 확인할 것', s.asks],
        ] as const
      ).map(
        ([title, list]) =>
          list.length > 0 && (
            <section key={title} className="avoid-break">
              <h3 className="mt-5 mb-2 border-b border-slate-300 pb-1 text-[1rem] font-bold text-slate-900">{title}</h3>
              <ul className="flex flex-col gap-1 pl-5">
                {list.map((l) => (
                  <li key={l} className="list-disc text-[0.9375rem] break-keep text-slate-800 [overflow-wrap:anywhere]">
                    {l}
                  </li>
                ))}
              </ul>
            </section>
          ),
      )}
      <footer className="mt-5 flex flex-col gap-0.5 border-t border-slate-200 pt-2 text-[0.8125rem] text-slate-500">
        {s.notes.map((n) => (
          <p key={n}>※ {n}</p>
        ))}
        {peer && <p>※ {peerNote(peer)}</p>}
        {sender && <p className="mt-1 text-[0.875rem] font-semibold text-slate-800">{sender}</p>}
      </footer>
    </article>
  )
}

/** 켜고 끄는 한 줄 — 끄면 종이 · 카톡 글에서 같이 빠진다 */
function PickLine({ text, on, onToggle }: { text: string; on: boolean; onToggle: () => void }) {
  return (
    <li>
      <label className="tap flex min-h-11 cursor-pointer items-center gap-2.5 py-1.5" data-testid="fin-line" data-on={on ? '1' : '0'}>
        <input type="checkbox" checked={on} onChange={onToggle} className="size-5 shrink-0 accent-brand-600" />
        <span className={`t-body min-w-0 break-keep [overflow-wrap:anywhere] ${on ? 'text-slate-900' : 'text-slate-500'}`}>{text}</span>
      </label>
    </li>
  )
}

export function FinSheet({
  record,
  today,
  workspaceId,
  onSaved,
  onUpload,
  onClose,
}: {
  record: ClientOpsRecord
  today: string
  workspaceId: string | null
  onSaved: (record: ClientOpsRecord) => void
  /** 지난해 재무제표 올리기 — 서류 올리기 창 */
  onUpload?: () => void
  onClose: () => void
}) {
  const { showToast } = useToast()
  const auth = useContext(AuthContext)
  const me = auth?.session?.user.id ?? 'local'
  const sender = useSenderLine()
  const { ent } = useEntitlements()
  const customer = useCustomerAudience()
  const years = useMemo(() => finYearsOf(record), [record])
  const sheet = useMemo(() => buildFinSheet(record, years), [record, years])
  // 판정이 달라진 것 — 결산 숫자만 지난해 것으로 바꿔 같은 판정을 다시(구독 고객 계정에는 없다)
  const shift = useMemo(
    () => (customer ? [] : finShift(record, (r) => buildInsights(r, today, [], (key) => key !== 'grants' && featureUsable(ent, key)), nowIso())),
    [record, today, ent, customer],
  )
  const [off, setOff] = useState<ReadonlySet<string>>(new Set())
  const [mine, setMine] = useState(false)
  const [busy, setBusy] = useState(false)
  /** 복사하거나 인쇄했나 — 그 뒤에야 [보냈어요] 가 앞에 선다 */
  const [took, setTook] = useState(false)
  const docs = useMemo(() => finDocsOf(record), [record])
  const [reread, setReread] = useState<'idle' | 'busy' | string>('idle')
  const shown: Sheet | null = sheet && { ...sheet, lines: sheet.lines.filter((l) => !off.has(l)), asks: sheet.asks.filter((l) => !off.has(l)) }
  // D-1117 같은 업종 중소기업의 숫자 — 법인만 센 통계라 개인사업자에게는 그리지 않는다
  const peerable = useMemo(() => peerFits(record), [record])
  const pick = useMemo(() => peerPick(record), [record])
  const peer = useMemo(() => peerOf(pick.code, years), [pick.code, years])
  // 종이 · 글에는 사람이 업종을 골랐거나 켠 때만 — 등록증 글로 읽은 업종이 다르면 엉뚱한 숫자가 고객께 간다
  const [peerOn, setPeerOn] = useState<boolean | null>(null)
  const peerGiven = peerOn ?? pick.chosen
  const given = peerable && peerGiven ? peer : null
  const choosePeer = async (code: string) => {
    if (busy || code === record.peerCode) return
    setBusy(true)
    try {
      onSaved(await editClient(workspaceId, record.id, (fresh) => ({ ...fresh, peerCode: code })))
      setTook(false)
    } catch (cause) {
      showToast(errorText(cause, '저장하지 못했어요 — 다시 골라 주세요'))
    } finally {
      setBusy(false)
    }
  }
  const text = shown ? finKakao(shown, customerWho(record), sender, given) : ''
  const year = sheet ? sheet.years[sheet.years.length - 1].year : 0
  const sentOn = year ? (record.notices?.[finNoticeKey(year)] ?? '') : ''
  const toggle = (l: string) =>
    setOff((cur) => {
      const next = new Set(cur)
      if (next.has(l)) next.delete(l)
      else next.add(l)
      setTook(false)
      return next
    })

  const copy = async () => {
    const ok = await copyText(text)
    if (ok) setTook(true)
    showToast(ok ? '글을 복사했어요 — 카톡 · 문자에 붙여 보내고 [보냈어요] 를 눌러 주세요' : '복사하지 못했어요 — 다시 눌러 주세요')
  }
  const sent = async () => {
    if (busy || !shown) return
    setBusy(true)
    try {
      const r = await markNoticeSent(finNotice(record, shown, text), { workspaceId, logOwner: me, today, known: [record] })
      onSaved(r.saved)
      showToast(`${record.companyName} — ${year}년 결산 이야기를 보낸 것으로 적었어요`, {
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
  const readAgain = async () => {
    if (reread === 'busy') return
    setReread('busy')
    try {
      const r = await rereadFinDocs(record, docs)
      if (r.years.length) onSaved(await editClient(workspaceId, record.id, (fresh) => r.apply(fresh)))
      setReread(
        r.years.length
          ? `${r.years.join(' · ')}년 숫자를 읽었어요.`
          : r.read === 0
            ? '파일의 글자를 읽지 못했어요 — 글자를 고를 수 있는 PDF로 다시 올려 주세요.'
            : '읽어 봤지만 새로 나온 해가 없어요 — 지난해 재무제표를 올려 주세요.',
      )
    } catch (cause) {
      setReread(errorText(cause, '다시 읽지 못했어요 — 다시 눌러 주세요'))
    }
  }

  if (!sheet || !shown) {
    const only = years[0]
    return (
      <Modal open size="md" title="지난해와 결산 비교" onClose={onClose}>
        <div className="flex flex-col gap-4" data-testid="fin-empty">
          <p className="t-body break-keep text-slate-800">{only ? `${only.year}년 결산 숫자만 있어요 — ${only.year - 1}년이나 ${only.year + 1}년 것이 하나 더 있으면 바로 견줘 드려요.` : '아직 결산 숫자가 없어요 — 재무제표를 올리면 바로 견줘 드려요.'}</p>
          <p className="t-sub break-keep text-slate-600">재무제표 한 장에는 보통 지난해(전기) 숫자가 같이 있어요.</p>
          <div className="flex flex-wrap gap-2">
            {docs.length > 0 && (
              <Button variant={reread === 'idle' ? 'primary' : 'secondary'} onClick={() => void readAgain()} disabled={reread === 'busy'} data-testid="fin-reread">
                <RefreshCw aria-hidden="true" className="size-4" /> {reread === 'busy' ? '읽는 중…' : `서류함의 결산 서류 ${docs.length}개 다시 읽기`}
              </Button>
            )}
            {onUpload && (
              <Button variant={docs.length > 0 && reread === 'idle' ? 'secondary' : 'primary'} onClick={onUpload} data-testid="fin-upload">
                재무제표 올리기
              </Button>
            )}
          </div>
          {reread !== 'idle' && reread !== 'busy' && (
            <p role="status" className="t-sub break-keep text-slate-700" data-testid="fin-reread-result">
              {reread}
            </p>
          )}
          {/* 한 해뿐이어도 같은 업종과는 견줄 수 있다 */}
          {peerable && only && (peer || peerOf('ALL', years)) && <PeerBox pick={pick} table={peer} busy={busy} onPick={(c) => void choosePeer(c)} />}
        </div>
      </Modal>
    )
  }

  const innerCount = sheet.inner.length + shift.length
  return (
    <>
      <Modal
        open
        size="lg"
        title={`${year - 1}년 → ${year}년 결산 비교`}
        headerAction={<ShowPaperButton company={record.companyName} title={`${year}년 결산 비교`} />}
        onClose={() => {
          if (!busy) onClose()
        }}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => {
                window.print()
                setTook(true)
              }}
              data-testid="fin-print"
            >
              <Printer aria-hidden="true" className="size-4" /> 인쇄
            </Button>
            <SmsButton phone={record.contactPhone} text={text} name={record.companyName} onOpen={() => setTook(true)} testId="fin-sms" />
            <Button variant={took ? 'secondary' : 'primary'} onClick={() => void copy()} disabled={busy} data-testid="fin-copy">
              <Copy aria-hidden="true" className="size-4" /> 카톡 요약
            </Button>
            <Button variant={took ? 'primary' : 'secondary'} onClick={() => void sent()} disabled={busy} data-testid="fin-sent">
              {busy ? '적는 중…' : '보냈어요'}
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-4" data-testid="fin-sheet" data-year={year}>
          {sentOn && <p className="t-sub break-keep text-slate-600">{md(sentOn)}에 보낸 것으로 적혀 있어요</p>}
          {(
            [
              ['달라진 것', sheet.lines],
              ['같이 확인할 것', sheet.asks],
            ] as const
          ).map(
            ([title, list]) =>
              list.length > 0 && (
                <section key={title} data-testid={title === '달라진 것' ? 'fin-lines' : 'fin-asks'}>
                  <h3 className="t-card font-semibold text-slate-900">{title}</h3>
                  <ul>
                    {list.map((l) => (
                      <PickLine key={l} text={l} on={!off.has(l)} onToggle={() => toggle(l)} />
                    ))}
                  </ul>
                </section>
              ),
          )}
          <FinTable s={sheet} />
          {peerable && (peer || peerOf('ALL', years)) && (
            <PeerBox
              pick={pick}
              table={peer}
              busy={busy}
              onPick={(c) => void choosePeer(c)}
              on={peerGiven}
              onToggle={() => {
                setPeerOn(!peerGiven)
                setTook(false)
              }}
            />
          )}
          {innerCount > 0 && (
            <div>
              <button type="button" aria-expanded={mine} onClick={() => setMine((v) => !v)} className="tap t-sub flex min-h-10 items-center gap-1 font-semibold text-slate-700 hover:underline" data-testid="fin-mine-toggle">
                <ChevronRight aria-hidden="true" className={`size-4 ${mine ? 'rotate-90' : ''}`} /> 나만 보기 {innerCount}
                <span className="font-normal text-slate-500">· 종이와 글에는 안 들어가요</span>
              </button>
              {mine && (
                <ul className="flex flex-col gap-1.5 rounded-(--radius-control) border border-slate-200 bg-white px-3.5 py-2.5" data-testid="fin-mine">
                  {sheet.inner.map((l) => (
                    <li key={l} className="t-sub break-keep text-slate-800 [overflow-wrap:anywhere]">
                      {l}
                    </li>
                  ))}
                  {shift.map((x) => (
                    <li key={x.key} className="t-sub break-keep text-slate-800 [overflow-wrap:anywhere]" data-testid="fin-shift" data-key={x.key}>
                      <b className="font-semibold">{x.label}</b> — {year - 1}년 숫자로는 &apos;{x.was}&apos;, {year}년 숫자로는 &apos;{x.is}&apos;
                      {x.headline && <span className="block text-slate-600">{x.headline}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <p className="t-meta break-keep text-slate-500">{sheet.notes[0]}</p>
        </div>
      </Modal>
      {createPortal(
        <div className="print-document print-solo hidden bg-white text-slate-900 print:block" aria-hidden="true">
          <FinPaper s={shown} peer={given} sender={sender} today={today} />
        </div>,
        document.body,
      )}
    </>
  )
}
