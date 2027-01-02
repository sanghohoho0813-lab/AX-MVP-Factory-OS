/**
 * D-352 맞춤 진단서 한 장 — 미리 보고 · 인쇄(PDF) · 카톡 요약. 화면 미리보기와 인쇄 종이는 같은 내용(DiagnosisDocument).
 * 성과 보고서(ClientReportSheet)와 같은 틀: 화면은 Modal, 종이는 body 바로 아래 .print-document.print-solo.
 * 고객에게 드리는 종이 — 수수료 · 영업자 · 메모 · 업무 일기는 들어가지 않는다(clientDiagnosis 가 고른 것만).
 */
import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Copy, Printer } from 'lucide-react'
import type { ClientOpsRecord, DiagnosisGiven } from '../../types/clientOps'
import type { Insight, InsightTone } from '../../services/clientInsights'
import { buildDiagnosis, diagnosisKakao, givenOf, sinceLines, withDiagnosisGiven, type DiagnosisLine, type DiagnosisSheet } from '../../services/clientDiagnosis'
import { localDateOf, nowIso } from '../../lib/appClock'
import { useSenderLine } from '../layout/useCurrentUser'
import { stepsText } from '../../services/consultTalk'
import { Modal } from '../ui/Modal'
import { ShowPaperButton } from '../ui/ShowPaperButton'
import { Button } from '../ui/Button'
import { copyText } from '../../lib/copyText'
import { useToast } from '../ui/toastContext'
import { followNote, type PitchFollowResult } from '../../services/pitchFollow'

const ymd = (d: string) => (d ? `${d.slice(0, 4)}. ${Number(d.slice(5, 7))}. ${Number(d.slice(8, 10))}.` : '')
const TONE_CLASS: Record<InsightTone, string> = {
  good: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  maybe: 'border-sky-300 bg-sky-50 text-sky-900',
  need: 'border-amber-300 bg-amber-50 text-amber-900',
  done: 'border-slate-300 bg-slate-50 text-slate-700',
  no: 'border-slate-200 bg-white text-slate-500',
}

function ToneTag({ l }: { l: DiagnosisLine }) {
  return <span className={`inline-block shrink-0 rounded-full border px-2 py-0.5 text-[0.8rem] font-bold whitespace-nowrap ${TONE_CLASS[l.tone]}`}>{l.toneLabel}</span>
}

export function DiagnosisDocument({ d, sender, printing }: { d: DiagnosisSheet; sender: string; printing?: boolean }) {
  const H = ({ children }: { children: string }) => <h3 className="mt-5 mb-2 border-b border-slate-300 pb-1 text-[1rem] font-bold text-slate-900">{children}</h3>
  return (
    <article className={printing ? 'px-8 py-6' : ''} data-testid={printing ? 'diagnosis-print' : 'diagnosis-preview'}>
      <header className="flex flex-wrap items-end justify-between gap-2 border-b-2 border-brand-700 pb-2">
        <div className="min-w-0">
          <p className="text-[0.875rem] font-semibold text-brand-700">우리 회사 맞춤 진단</p>
          <h2 className="text-[1.5rem] font-bold break-keep text-slate-900 [overflow-wrap:anywhere]">{d.companyName} 맞춤 진단서</h2>
        </div>
        <p className="text-[0.875rem] text-slate-600">{ymd(d.today)} 기준</p>
      </header>

      {d.snapshot.length > 0 && (
        <dl className="avoid-break mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3" data-testid="diagnosis-snapshot">
          {d.snapshot.map((x) => (
            <div key={x.label} className="min-w-0 rounded-[10px] border border-slate-200 bg-slate-50 px-3 py-2">
              <dt className="text-[0.875rem] text-slate-600">{x.label}</dt>
              <dd className="text-[1rem] font-bold break-keep text-slate-900 [overflow-wrap:anywhere]">{x.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {d.since && sinceLines(d.since).length > 0 && (
        <>
          <H>{`지난 진단(${ymd(d.since.date)}) 뒤 달라진 것`}</H>
          <ul className="flex flex-col gap-1" data-testid="diagnosis-since">
            {d.since.changed.map((c) => (
              <li key={c.key} className="avoid-break text-[0.9375rem] break-keep text-slate-800 [overflow-wrap:anywhere]" data-better={c.better ? '1' : '0'}>
                <span aria-hidden="true" className={c.better ? 'font-bold text-emerald-700' : 'font-bold text-amber-700'}>
                  {c.better ? '▲ ' : '▼ '}
                </span>
                <b>{c.label}</b> — {c.from} → <b>{c.to}</b>
              </li>
            ))}
            {d.since.received.length > 0 && (
              <li className="avoid-break text-[0.9375rem] break-keep text-slate-800 [overflow-wrap:anywhere]">
                <span aria-hidden="true" className="font-bold text-emerald-700">
                  ✓{' '}
                </span>
                받은 자료: {d.since.received.join(' · ')}
              </li>
            )}
          </ul>
        </>
      )}

      <H>먼저 제안드리는 것</H>
      {d.picks.length === 0 ? (
        <p className="text-[0.9375rem] text-slate-600" data-testid="diagnosis-no-picks">
          지금 자료로는 바로 제안드릴 것이 아직 없습니다 — 아래 자료를 받으면 바로 다시 진단해 드립니다.
        </p>
      ) : (
        <ol className="flex flex-col gap-2" data-testid="diagnosis-picks">
          {d.picks.map((p, i) => (
            <li key={p.key} className="avoid-break flex min-w-0 gap-3 rounded-[10px] border border-slate-200 bg-white px-3 py-2.5" data-testid="diagnosis-pick" data-key={p.key}>
              <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-700 text-[0.9375rem] font-bold text-white">
                {i + 1}
              </span>
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="flex flex-wrap items-center gap-2">
                  <b className="text-[1rem] text-slate-900">{p.label}</b>
                  <ToneTag l={p} />
                </span>
                <span className="text-[0.9375rem] break-keep text-slate-800 [overflow-wrap:anywhere]">{p.text}</span>
                {p.amount && <span className="text-[1rem] font-bold break-keep text-emerald-800 [overflow-wrap:anywhere]">{p.amount}</span>}
                {p.easy && (
                  <span className="text-[0.875rem] break-keep text-slate-600 [overflow-wrap:anywhere]" data-testid="diagnosis-pick-easy">
                    쉽게 말하면 — {p.easy}
                  </span>
                )}
                {p.steps && p.steps.length > 0 && (
                  <span className="text-[0.875rem] break-keep text-slate-600 [overflow-wrap:anywhere]" data-testid="diagnosis-pick-steps">
                    진행 순서 — {stepsText(p.steps)}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ol>
      )}

      {d.others.length > 0 && (
        <>
          <H>함께 살펴본 것</H>
          <table className="w-full text-[0.9375rem]" data-testid="diagnosis-others">
            <tbody>
              {d.others.map((o) => (
                <tr key={o.key} className="avoid-break border-b border-slate-100">
                  <td className="w-28 py-1.5 pr-2 align-top font-semibold break-keep text-slate-900">{o.label}</td>
                  <td className="w-px py-1.5 pr-2 align-top whitespace-nowrap">
                    <ToneTag l={o} />
                  </td>
                  <td className="py-1.5 align-top break-keep text-slate-700 [overflow-wrap:anywhere]">
                    {o.text}
                    {o.amount && <b className="ml-1 text-emerald-800">{o.amount}</b>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {d.requests.length > 0 && (
        <>
          <H>보내 주실 자료</H>
          {d.requests.length > 0 && (
            <ul className="flex flex-col gap-1" data-testid="diagnosis-requests">
              {d.requests.map((r) => (
                <li key={r.label} className="avoid-break text-[0.9375rem] break-keep text-slate-800 [overflow-wrap:anywhere]">
                  ☐ <b>{r.label}</b>
                  {r.where && <span className="text-slate-600"> — {r.where}</span>}
                  <span className="text-[0.875rem] text-slate-500"> · {r.for.join(' · ')} 진단에 씁니다</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <H>이렇게 진행합니다</H>
      <ol className="flex flex-col gap-1 pl-5" data-testid="diagnosis-steps">
        {d.steps.map((s) => (
          <li key={s} className="list-decimal text-[0.9375rem] break-keep text-slate-800">
            {s}
          </li>
        ))}
      </ol>

      <footer className="mt-6 flex flex-col gap-0.5 border-t border-slate-200 pt-2 text-[0.8rem] text-slate-500">
        {d.notes.map((n) => (
          <p key={n}>※ {n}</p>
        ))}
        {sender && <p className="mt-1 font-semibold text-slate-600">{sender}</p>}
      </footer>
    </article>
  )
}

export function ClientDiagnosisSheet({
  record,
  insights,
  today,
  onClose,
  onGiven,
  onFollow,
  lastReply,
}: {
  record: ClientOpsRecord
  insights: readonly Insight[]
  today: string
  onClose: () => void
  /** D-363 인쇄 · 카톡 요약을 누르면 '드린 기록' 을 업체 기록에 남긴다(알림 없이 저장 — 실패하면 false) */
  onGiven?: (next: ClientOpsRecord) => Promise<boolean>
  /** D-971 드린 기록을 남긴 뒤 — '반응 확인' 할 일(넣음 · 기한 옮김 · 이미 있음 · 넣지 못함). 개요 · 맞춤 추천 탭이 같은 훅(usePitchFollow)을 넘긴다 */
  onFollow?: (given: DiagnosisGiven) => Promise<PitchFollowResult>
  /** D-983 지난 반응 한 줄(usePitchFollow lastReply) — 화면에만(종이 · 카톡 요약에는 넣지 않는다 — 들은 말은 업무 일기 메모) */
  lastReply?: string
}) {
  const sender = useSenderLine()
  const { showToast } = useToast()
  const d = useMemo(() => buildDiagnosis(record, insights, today), [record, insights, today])
  const last = record.diagnosisGiven?.[0]
  const lastDate = last ? localDateOf(last.at) : ''
  // D-974 기록이 아는 것은 한 일뿐 — '드렸어요' 라고 쓰지 않는다(전달 · 반응은 사람이 확인)
  const didName = (h: 'print' | 'kakao') => (h === 'print' ? '인쇄했어요' : '카톡 요약을 복사했어요')
  /** 드린 기록 — 저장이 안 돼도 진단서는 그대로(인쇄 · 복사는 막지 않는다) */
  // 저장 · 할 일 넣기가 끝나기 전에 또 눌리지 않게(운영에서 빠르게 두 번 → 두 줄 방지 · 훅도 진행 중인 일에 합류시킨다)
  const [busy, setBusy] = useState(false)
  const recordGiven = async (how: 'print' | 'kakao'): Promise<{ kept: boolean; given: DiagnosisGiven | null }> => {
    if (!onGiven) return { kept: true, given: null }
    const given = givenOf(d, how, nowIso())
    const kept = await onGiven(withDiagnosisGiven(record, given)).catch(() => false)
    return { kept, given: kept ? given : null }
  }
  /** D-971 기록이 남았을 때만 — '전달 · 반응 확인' 할 일. 실패해도 진단서 · 기록은 그대로이고, 못 넣었으면 그렇다고 알린다(글은 공고 알림과 같은 followNote) */
  const follow = async (given: DiagnosisGiven | null): Promise<string> => {
    if (!given || !onFollow) return ''
    return followNote(await onFollow(given).catch((): PitchFollowResult => ({ kind: 'failed' })))
  }
  return (
    <>
      <Modal
        open
        size="lg"
        title="맞춤 진단서 한 장"
        headerAction={<ShowPaperButton company={record.companyName} title="맞춤 진단서" />}
        onClose={onClose}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="secondary"
              data-testid="diagnosis-kakao"
              disabled={busy}
              onClick={async () => {
                if (!(await copyText(diagnosisKakao(d, sender)))) return showToast('복사하지 못했어요 — 다시 눌러 주세요')
                setBusy(true)
                try {
                  const { kept, given } = await recordGiven('kakao')
                  const note = await follow(given)
                  showToast(kept ? `진단 요약을 복사했어요 — 카톡에 붙여 넣으세요 · 복사한 기록도 남겼어요${note}` : '진단 요약을 복사했어요 — 복사한 기록은 남기지 못했어요(다시 누르면 남겨요)')
                } finally {
                  setBusy(false)
                }
              }}
            >
              <Copy aria-hidden="true" className="size-4" /> 카톡 요약
            </Button>
            <Button
              variant="primary"
              data-testid="diagnosis-print-button"
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                try {
                  const { kept, given } = await recordGiven('print')
                  if (!kept) showToast('인쇄한 기록은 남기지 못했어요 — 인쇄는 그대로 할 수 있어요')
                  // 인쇄 창을 먼저 — 할 일 넣기(조회 · 저장)를 기다리게 하지 않는다. 알림은 인쇄 창을 닫은 뒤에 보인다
                  window.print()
                  const note = await follow(given)
                  if (note) showToast(`인쇄한 기록을 남겼어요${note}`)
                } finally {
                  setBusy(false)
                }
              }}
            >
              <Printer aria-hidden="true" className="size-4" /> 인쇄 · PDF로 저장
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-3">
          <p className="t-sub break-keep text-slate-600">대표님께 드리는 종이예요 — 맞춤 추천 판정 그대로 · 수수료 · 영업자 · 메모 · 업무 일기는 들어가지 않아요.</p>
          {/* D-363 언제 무엇을 뽑았나 — 화면에만(종이에는 '달라진 것' 만) */}
          <p className="t-sub rounded-(--radius-control) border border-slate-200 bg-slate-50 px-3 py-2 break-keep text-slate-700" data-testid="diagnosis-given-note" data-state={!last ? 'first' : lastDate === today ? 'today' : 'before'}>
            {!last
              ? `처음 만드는 진단서예요 — [인쇄] 나 [카톡 요약] 을 누르면 그날 · 판정이 업체 기록에 남고${onFollow ? " · 3일 뒤 '전달 · 반응 확인' 이 할 일에 들어가요" : ''}. 다음에 열면 그 뒤 달라진 것이 종이에 들어가요.`
              : lastDate === today
                ? `오늘 이미 ${didName(last.how)} — ${d.since ? `종이의 '달라진 것' 은 ${ymd(d.since.date)} 진단과 견준 거예요.` : '다음에 다시 열면 오늘 판정과 견줘요.'}`
                : `지난번 ${ymd(lastDate)} 에 ${didName(last.how)} — ${sinceLines(d.since).length ? '그 뒤 달라진 것을 종이에 넣었어요.' : '그 뒤 판정 · 요청 자료는 그대로예요.'}`}
          </p>
          {lastReply && (
            <p className="t-sub rounded-(--radius-control) border border-slate-200 bg-white px-3 py-2 break-keep text-slate-700 [overflow-wrap:anywhere]" data-testid="diagnosis-last-reply">
              {lastReply} <span className="text-slate-500">· 종이에는 들어가지 않아요</span>
            </p>
          )}
          {/* 우리가 조회할 것은 우리 일이다 — 고객 종이에는 적지 않고 여기에만 */}
          {d.ours.length > 0 && (
            <p className="t-sub break-keep text-slate-600" data-testid="diagnosis-ours">
              내가 조회할 것: {d.ours.join(' · ')} <span className="text-slate-500">· 종이에는 들어가지 않아요</span>
            </p>
          )}
          <div className="rounded-(--radius-control) border border-slate-200 bg-white p-4">
            <DiagnosisDocument d={d} sender={sender} />
          </div>
        </div>
      </Modal>
      {/* 인쇄 종이는 화면 맨 바깥(body 바로 아래)에 — 인쇄할 때 나머지 화면을 통째로 빼서 빈 쪽이 생기지 않게(index.css .print-solo) */}
      {createPortal(
        <div className="print-document print-solo hidden bg-white text-slate-900 print:block" aria-hidden="true">
          <DiagnosisDocument d={d} sender={sender} printing />
        </div>,
        document.body,
      )}
    </>
  )
}
