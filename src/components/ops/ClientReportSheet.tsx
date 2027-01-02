/**
 * 업체 성과 보고서 한 장 (D-154) — 미리 보고 · 기간 고르고 · 인쇄(PDF) · 카톡 요약.
 * 화면 미리보기와 인쇄 종이는 같은 내용(ReportDocument). 인쇄할 때는 .print-document 만 찍힌다(index.css).
 */
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { createPortal } from 'react-dom'
import { Copy, Printer } from 'lucide-react'
import type { ClientOpsRecord } from '../../types/clientOps'
import { serviceStateOf } from '../../types/clientOps'
import { buildClientReport, reportKakao, reportPeriods, reportPeriodWord, REPORT_PERIOD_LABEL, type ClientReport, type ReportPeriod } from '../../services/clientReport'
import { subsidyLeftText } from '../../services/subsidyIncome'
import { toolSayName } from '../../services/sayName'
import { useSubsidyBook } from './useSubsidyBook'
import { useSenderLine } from '../layout/useCurrentUser'
import { formatKrwCompact } from '../../lib/format'
import { Modal } from '../ui/Modal'
import { ShowPaperButton } from '../ui/ShowPaperButton'
import { Button } from '../ui/Button'
import { copyText } from '../../lib/copyText'
import { useToast } from '../ui/toastContext'

const won = (n: number) => `${n.toLocaleString('ko-KR')}원`
const ymd = (d: string) => (d ? `${d.slice(0, 4)}. ${Number(d.slice(5, 7))}. ${Number(d.slice(8, 10))}.` : '')
const md = (d: string) => (d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : '')

export function ReportDocument({ r, printing, sender, verdicts }: { r: ClientReport; printing?: boolean; sender: string; /** D-1059 분석 결과 글(판정 · 예상 금액)까지 — 직접 켰을 때만 */ verdicts: boolean }) {
  const tiles: [string, string][] = [
    [r.headline.securedBasis === 'selected' ? r.headline.selectedMoneyWord : '확보한 자금', r.headline.securedBasis === 'none' ? '—' : formatKrwCompact(r.headline.securedTotal)],
    [r.headline.selectedWord, `${r.headline.selectedCount}건`],
    ['끝낸 업무', `${r.headline.doneCount}건`],
    ['정리된 서류', `${r.headline.documentsReady}가지`],
  ]
  const H = ({ children }: { children: string }) => <h3 className="mt-5 mb-2 border-b border-slate-300 pb-1 text-[1rem] font-bold text-slate-900">{children}</h3>
  const Empty = ({ children }: { children: string }) => <p className="text-[0.9375rem] text-slate-500">{children}</p>
  return (
    <article className={printing ? 'px-8 py-6' : ''} data-testid={printing ? 'report-print' : 'report-preview'}>
      <header className="flex flex-wrap items-end justify-between gap-2 border-b-2 border-brand-700 pb-2">
        <div className="min-w-0">
          <p className="text-[0.875rem] font-semibold text-brand-700">{reportPeriodWord(r)} 함께 만든 성과</p>
          <h2 className="text-[1.5rem] font-bold break-keep [overflow-wrap:anywhere] text-slate-900">{r.companyName} 성과 보고서</h2>
        </div>
        <p className="text-[0.875rem] text-slate-600">
          {ymd(r.from)} ~ {ymd(r.to)}
        </p>
      </header>

      <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 avoid-break">
        {tiles.map(([k, v]) => (
          <div key={k} className="rounded-[10px] border border-slate-200 bg-slate-50 px-3 py-2">
            <dt className="text-[0.875rem] text-slate-600">{k}</dt>
            <dd className="text-[1.2rem] font-bold break-keep text-slate-900" data-testid={`report-tile-${k}`}>{v}</dd>
          </div>
        ))}
      </dl>

      <H>확보한 자금</H>
      {r.money.length === 0 ? (
        <Empty>이 기간에 선정 · 입금된 자금은 아직 없습니다.</Empty>
      ) : (
        <table className="w-full text-[0.9375rem]">
          <tbody>
            {r.money.map((m, i) => (
              <tr key={i} className="border-b border-slate-100 avoid-break">
                <td className="w-16 py-1.5 align-top text-slate-600">{md(m.date)}</td>
                <td className="py-1.5 align-top break-keep [overflow-wrap:anywhere] text-slate-900">
                  {m.name}
                  <span className="block text-[0.875rem] text-slate-500">{m.note ?? (m.kind === 'executed' ? `${m.selectedAt ? `선정 ${md(m.selectedAt)} → ` : ''}입금` : '선정 · 입금 전')}</span>
                </td>
                <td className="py-1.5 text-right align-top font-semibold whitespace-nowrap text-slate-900">{won(m.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {r.goals.length > 0 && (
        <>
          <H>함께 정한 목표를 이룬 것</H>
          <ul className="flex flex-col gap-1 text-[0.9375rem]">
            {r.goals.map((g, i) => (
              <li key={i} className="avoid-break [overflow-wrap:anywhere]"><span className="inline-block w-16 text-slate-600">{g.yearOnly ? `${g.date.slice(0, 4)}년` : md(g.date)}</span>{g.text}</li>
            ))}
          </ul>
        </>
      )}

      <H>끝낸 업무</H>
      {r.done.length === 0 ? <Empty>이 기간에 끝낸 업무는 아직 없습니다.</Empty> : (
        <ul className="flex flex-col gap-1 text-[0.9375rem]">
          {r.done.map((d, i) => (
            <li key={i} className="avoid-break"><span className="inline-block w-16 text-slate-600">{md(d.date)}</span>{d.label}</li>
          ))}
        </ul>
      )}

      {r.inProgress.length > 0 && (
        <>
          <H>진행 중인 업무</H>
          <ul className="flex flex-col gap-1.5 text-[0.9375rem]">
            {r.inProgress.map((d, i) => (
              <li key={i} className="avoid-break [overflow-wrap:anywhere]">
                <b className="font-semibold">{d.label}</b> <span className="text-slate-500">· {d.status}</span>
                {d.nextStep ? (
                  <span className="block text-slate-700">다음: {d.nextStep}{d.dueDate ? ` (목표 ${md(d.dueDate)})` : ''}</span>
                ) : d.dueDate ? (
                  <span className="block text-slate-700">목표 {md(d.dueDate)}</span>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      )}

      {r.tools.length > 0 && (
        <>
          <H>{verdicts ? '분석 · 판정 요약' : '함께 검토한 것'}</H>
          <ul className="flex flex-col gap-2 text-[0.9375rem]">
            {r.tools.map((t, i) => (
              <li key={i} className="avoid-break [overflow-wrap:anywhere]">
                <b className="font-semibold">{toolSayName(t.title)}</b> <span className="text-slate-600">· {verdicts ? `${t.verdict} ` : ''}({md(t.date)})</span>
                {verdicts && t.summary && <span className="block whitespace-pre-line text-slate-700">{t.summary}</span>}
              </li>
            ))}
          </ul>
        </>
      )}

      <H>다음에 챙길 것(60일)</H>
      {r.next.length === 0 ? <Empty>60일 안에 챙길 마감은 없습니다.</Empty> : (
        <ul className="flex flex-col gap-1 text-[0.9375rem]">
          {r.next.map((n, i) => (
            <li key={i} className="avoid-break [overflow-wrap:anywhere]"><span className="inline-block w-16 font-semibold text-slate-800">{md(n.date)}</span>{n.text}</li>
          ))}
        </ul>
      )}

      <footer className="mt-6 border-t border-slate-200 pt-2 text-[0.8rem] text-slate-500">
        {sender} — 업체 기록을 바탕으로 정리했습니다. 금액은 실제로 확인된 것만 담았습니다.
      </footer>
    </article>
  )
}

export function ClientReportSheet({
  record,
  workspaceId,
  today,
  initialPeriod,
  onClose,
}: {
  record: ClientOpsRecord
  /** D-1008 받은 고용지원금을 읽는 작업공간 */
  workspaceId: string | null
  today: string
  /** D-212: 오늘 · 1주년 줄에서 열면 최근 12개월 */
  initialPeriod?: ReportPeriod
  onClose: () => void
}) {
  // D-162: 보고서 서명 — Pilot 은 자기 이름(대표 이름으로 나가지 않는다)
  const sender = useSenderLine()
  const { showToast } = useToast()
  const periods = reportPeriods(record, today)
  const [period, setPeriod] = useState<ReportPeriod>(initialPeriod ?? periods.first)
  const subsidy = useSubsidyBook(workspaceId, record.id)
  // D-1057 내가 적은 다음 할 일은 꺼 둔 채 — 고객이 봐도 되는 것만 켜면 종이에 들어간다(예전에는 적어 둔 그대로 찍혔다)
  const [openSteps, setOpenSteps] = useState<ReadonlySet<string>>(() => new Set())
  const r = useMemo(() => buildClientReport(record, today, period, undefined, subsidy.book, openSteps), [record, today, period, subsidy.book, openSteps])
  // D-1059 분석 결과 글에는 '진행 가능성 낮음 · 연간 약 1,200만원' 같은 판정 · 예상 금액이 들어 있다 — 이름만 넣고, 글은 직접 켤 때만
  const [verdicts, setVerdicts] = useState(false)
  const own = r.inProgress.filter((d) => d.own && d.key)
  const left = subsidyLeftText(subsidy.book, r.subsidyOverlap, r.subsidyShort)
  return (
    <>
      <Modal
        open
        size="lg"
        title="성과 보고서 한 장"
        headerAction={<ShowPaperButton company={record.companyName} title="성과 보고서" disabled={subsidy.state === 'loading'} />}
        onClose={onClose}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" data-testid="report-kakao" disabled={subsidy.state === 'loading'} onClick={async () => showToast((await copyText(reportKakao(r))) ? '카톡 요약을 복사했습니다' : '복사하지 못했습니다')}>
              <Copy aria-hidden="true" className="size-4" /> 카톡 요약
            </Button>
            <Button variant="primary" data-testid="report-print-button" disabled={subsidy.state === 'loading'} onClick={() => window.print()}>
              <Printer aria-hidden="true" className="size-4" /> 인쇄 · PDF로 저장
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="기간">
            {periods.list.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={period === p}
                data-testid={`report-period-${p}`}
                onClick={() => setPeriod(p)}
                className={`tap t-sub min-h-11 rounded-full border px-3.5 font-semibold ${period === p ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}
              >
                {REPORT_PERIOD_LABEL[p]}
              </button>
            ))}
          </div>
          <p className="t-sub break-keep text-slate-600">고객에게 드리는 종이입니다 — 수수료 · 영업자 · 메모 · 업무 일기는 들어가지 않습니다.</p>
          {own.length > 0 && (
            <div className="rounded-(--radius-control) border border-slate-200 bg-white px-3 py-1.5" data-testid="report-own-steps">
              <p className="t-sub break-keep text-slate-600">업무에 적어 둔 다음 할 일은 빼 두었어요 — 고객이 봐도 되는 것만 켜세요.</p>
              {own.map((d) => (
                <label key={d.key} className="tap flex min-h-11 cursor-pointer items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={openSteps.has(d.key as string)}
                    onChange={() =>
                      setOpenSteps((cur) => {
                        const next = new Set(cur)
                        if (!next.delete(d.key as string)) next.add(d.key as string)
                        return next
                      })
                    }
                    className="size-5 shrink-0 accent-brand-600"
                  />
                  <span className="t-sub min-w-0 break-keep text-slate-800 [overflow-wrap:anywhere]">
                    {d.label} — {serviceStateOf(record.services, d.key as string).nextStep.trim()}
                  </span>
                </label>
              ))}
            </div>
          )}
          {r.goalsUnsure.length > 0 && (
            <p className="t-sub break-keep text-slate-600" data-testid="report-goals-unsure">
              이룬 날을 몰라 뺀 목표 {r.goalsUnsure.length}가지 — ‘{r.goalsUnsure.map((g) => g.text).join('’ · ‘')}’. 올해 목표에서 [이룬 날] 을 적으면 들어가요.
            </p>
          )}
          {r.goalsHeld.length > 0 && (
            <p className="t-sub break-keep text-slate-600 [overflow-wrap:anywhere]" data-testid="report-goals-held">
              이룬 목표 {r.goalsHeld.length}가지는 고객 글에 적기 곤란한 말이 있어 뺐어요 — ‘{r.goalsHeld.map((g) => g.text).join('’ · ‘')}’. 올해 목표에서 이름을 고치면 들어가요.
            </p>
          )}
          {r.tools.length > 0 && (
            <label className="tap flex min-h-11 cursor-pointer items-center gap-2.5 rounded-(--radius-control) border border-slate-200 bg-white px-3 py-1.5" data-testid="report-verdicts">
              <input type="checkbox" checked={verdicts} onChange={() => setVerdicts((v) => !v)} className="size-5 shrink-0 accent-brand-600" />
              <span className="t-sub min-w-0 break-keep text-slate-800">분석 결과 글도 넣기 — 판정 · 예상 금액이 들어 있어요</span>
            </label>
          )}
          {subsidy.state === 'failed' && (
            <p className="t-sub flex flex-wrap items-center gap-x-2 break-keep text-warning-800" data-testid="report-subsidy-failed">
              고용지원금 기록을 읽지 못해 받은 고용지원금은 빠져 있어요.
              <button type="button" onClick={subsidy.reload} className="tap min-h-10 font-semibold text-brand-700 hover:underline">다시 읽기</button>
            </p>
          )}
          {left && (
            <p className="t-sub flex flex-wrap items-center gap-x-2 break-keep text-slate-600" data-testid="report-subsidy-left">
              <span>{left}</span>
              <Link to={`/tools/employment/companies?client=${record.id}`} className="tap inline-flex min-h-10 items-center font-semibold text-brand-700 hover:underline sm:min-h-0">고용지원금에서 보기</Link>
            </p>
          )}
          <div className="rounded-(--radius-control) border border-slate-200 bg-white p-4">
            <ReportDocument r={r} sender={sender} verdicts={verdicts} />
          </div>
        </div>
      </Modal>
      {/* 인쇄 종이는 화면 맨 바깥(body 바로 아래)에 — 인쇄할 때 나머지 화면을 통째로 빼서 빈 쪽이 생기지 않게(index.css .print-solo) */}
      {createPortal(
        <div className="print-document print-solo hidden bg-white text-slate-900 print:block" aria-hidden="true">
          <ReportDocument r={r} printing sender={sender} verdicts={verdicts} />
        </div>,
        document.body,
      )}
    </>
  )
}
