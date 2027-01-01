/**
 * 신청 건의 다음 단계 한 줄 (D-152) — 접수했어요 → 결과(선정 · 탈락) → 성공보수 수금에 걸기.
 * 상태 고르기 칸(FundingSection)은 그대로 두고, 자주 하는 다음 걸음만 단추로 꺼내 놓는다.
 */
import { SmsButton } from '../ops/SmsButton'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CheckCircle2, Copy, Megaphone, Send, Wallet, XCircle } from 'lucide-react'
import { isGrantApp, type ClientOpsRecord, type FundingApplication } from '../../types/clientOps'
import { applyNews, applyStage, successFeeAmount, withApplyExecuted, withApplyResult, withApplySubmitted, withResultDueDate, withSuccessFee, type ApplyNewsKind } from '../../services/grants/grantApply'
import { depositsOf } from '../../services/grants/deposits'
import { feeFamily, openFirst } from '../../services/feeParts'
import { withFunding } from '../../services/clientOpsService'
import { copyText } from '../../lib/copyText'
import { useToast } from '../ui/toastContext'
import { daysLeftFrom, dueText } from '../../services/clientOpsAlerts'
import { formatKrwCompact as formatKrw, wonOf } from '../../lib/format'
import { Button } from '../ui/Button'

const inputCls = 'min-h-11 rounded-(--radius-control) border border-slate-300 px-2.5 py-2 text-[0.9375rem] focus:border-brand-500 focus:outline-none'
const RATES = [5, 10, 15]
const md = (iso: string | null | undefined) => (iso ? `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}` : '')

/** 확정 금액으로 채워 두는 칸 — 위 칸에서 확정 금액을 고치면 여기도 그 값으로(예전에는 옛 금액이 남아, 수금에 걸 때 고친 값을 덮었다 · D-1064) */
function useApproved(app: Pick<FundingApplication, 'approvedAmount'>) {
  const shown = (n: number | null) => (n ? n.toLocaleString('ko-KR') : '')
  const [seen, setSeen] = useState(app.approvedAmount)
  const [amount, setAmount] = useState(() => shown(app.approvedAmount))
  if (seen !== app.approvedAmount) {
    setSeen(app.approvedAmount)
    setAmount(shown(app.approvedAmount))
  }
  return [amount, setAmount] as const
}

export function ApplyStageBar({
  record,
  app,
  today,
  onUpdate,
  feesHref,
  publish,
}: {
  /** D-153: 고객 플랫폼 소식 올리기(연결된 업체만) */
  publish?: ((title: string, body: string, result: boolean) => Promise<void>) | null
  record: ClientOpsRecord
  app: FundingApplication
  today: string
  /** 최신 기록 위에서 바꾼다(다른 칸을 고치는 중이어도 덮지 않게) */
  onUpdate: (change: (r: ClientOpsRecord) => ClientOpsRecord, message: string) => void
  feesHref: string
}) {
  const stage = applyStage(app)
  // D-1032 손으로 적은 건(정책자금 등) — 접수 · 결과 · 알리기는 같이 쓰고, 성공보수 걸기만 없다(계약의 성공보수가 따로 있어 받을 돈이 두 번 생긴다 D-211). 들어온 돈은 위 '실제 입금액' 칸에
  const byHand = !isGrantApp(app)
  const [resultDue, setResultDue] = useState(app.resultDueDate ?? '')
  const [amount, setAmount] = useApproved(app)
  const [rate, setRate] = useState<number | null>(10)
  const [feeText, setFeeText] = useState('')

  if (stage === 'preparing') {
    return (
      <div className="flex flex-wrap items-end gap-2 border-t border-slate-100 pt-2.5" data-testid="apply-stage" data-stage="preparing">
        <label className="t-sub font-medium text-slate-600">
          결과 발표 예정일(알면)
          <input type="date" value={resultDue} onChange={(e) => setResultDue(e.target.value)} className={`mt-1 block ${inputCls}`} aria-label="결과 발표 예정일" />
        </label>
        <Button size="sm" variant="secondary" onClick={() => onUpdate((r) => withApplySubmitted(r, app.id, resultDue), `${app.programName || '신청'} — 접수로 바꿨습니다`)} data-testid="apply-submitted">
          <Send aria-hidden="true" className="size-4" /> 접수했어요
        </Button>
      </div>
    )
  }

  if (stage === 'waiting') {
    const left = app.resultDueDate ? daysLeftFrom(today, app.resultDueDate) : null
    const won = wonOf(amount) ?? 0
    return (
      <div className="flex flex-col gap-2 border-t border-slate-100 pt-2.5" data-testid="apply-stage" data-stage="waiting">
        <p className="t-sub text-slate-700" data-testid="apply-waiting">
          접수 {md(app.submittedAt)} · 결과 발표 {app.resultDueDate ? `${md(app.resultDueDate)} (${dueText(left)})` : '날짜 모름'}
        </p>
        <div className="flex flex-wrap items-end gap-2">
          <label className="t-sub font-medium text-slate-600">
            결과 발표 예정일
            <input
              type="date"
              value={resultDue}
              onChange={(e) => {
                setResultDue(e.target.value)
                onUpdate((r) => withResultDueDate(r, app.id, e.target.value), '결과 발표 예정일을 고쳤습니다')
              }}
              className={`mt-1 block ${inputCls}`}
              aria-label="결과 발표 예정일 고치기"
            />
          </label>
          <label className="t-sub font-medium text-slate-600">
            {byHand ? '확정 금액(알면)' : '선정 금액(알면)'}
            <input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="예: 3천만" className={`mt-1 block w-36 ${inputCls}`} aria-label="선정 금액" />
          </label>
          <Button size="sm" variant="primary" onClick={() => onUpdate((r) => withApplyResult(r, app.id, 'selected', won > 0 ? won : null), `${app.programName || '신청'} — 선정!`)} data-testid="apply-selected">
            <CheckCircle2 aria-hidden="true" className="size-4" /> {byHand ? '승인 · 선정됐어요' : '선정됐어요'}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onUpdate((r) => withApplyResult(r, app.id, 'rejected'), `${app.programName || '신청'} — 탈락으로 적었습니다`)} data-testid="apply-rejected">
            <XCircle aria-hidden="true" className="size-4" /> {byHand ? '안 됐어요' : '탈락'}
          </Button>
        </div>
        <NewsRow today={today} record={record} app={app} kind="submitted" publish={publish} onUpdate={onUpdate} />
      </div>
    )
  }

  if (stage === 'selected' && byHand) {
    return (
      <div className="flex flex-col gap-2 border-t border-slate-100 pt-2.5" data-testid="apply-stage" data-stage="selected-hand">
        {!app.executedAmount && <p className="t-sub text-slate-700">승인 · 선정{app.resultAt ? ` ${md(app.resultAt)}` : ''} — 돈이 들어오면 위 '실제 입금(실행)액' 칸에 적어 주세요. 그 돈을 조건으로 건 성공보수가 있으면 그때 받을 돈이 돼요</p>}
        <NewsRow today={today} record={record} app={app} kind="selected" publish={publish} onUpdate={onUpdate} />
      </div>
    )
  }

  if (stage === 'selected') {
    const fee = openFirst(feeFamily(record.fees, app.successFeeId))
    if (fee) {
      return (
        <div className="flex flex-col gap-2 border-t border-slate-100 pt-2.5" data-testid="apply-stage" data-stage="fee-set">
          <div className="flex flex-wrap items-center gap-2">
            <span className="t-sub font-semibold text-success-700">
              선정 {app.resultAt ? md(app.resultAt) : ''} · 성공보수 {fee.amount ? formatKrw(fee.amount) : '금액 미정'} {fee.receivedAt ? '받음' : fee.conditionMetAt ? '— 지금 받을 돈' : '수금에 걸림(지원금 입금 뒤)'}
            </span>
            <Link to={feesHref} className="tap t-sub inline-flex min-h-11 items-center gap-1 font-semibold text-brand-700 hover:underline">
              수금 보기 <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </div>
          <ExecutedRow app={app} today={today} onUpdate={onUpdate} />
          <NewsRow today={today} record={record} app={app} kind="selected" publish={publish} onUpdate={onUpdate} />
        </div>
      )
    }
    const approved = wonOf(amount) ?? 0
    const byRate = rate ? successFeeAmount(approved > 0 ? approved : null, rate) : null
    const typed = wonOf(feeText) ?? 0
    const feeAmount = typed > 0 ? typed : byRate
    return (
      <div className="flex flex-col gap-2 border-t border-slate-100 pt-2.5" data-testid="apply-stage" data-stage="selected">
        <p className="t-sub font-semibold text-success-700">선정됐어요{app.resultAt ? ` (${md(app.resultAt)})` : ''} — 성공보수를 수금에 걸어 두세요</p>
        <div className="flex flex-wrap items-end gap-2">
          <label className="t-sub font-medium text-slate-600">
            선정 금액
            <input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="예: 3천만" className={`mt-1 block w-36 ${inputCls}`} aria-label="선정 금액(성공보수 계산)" />
          </label>
          <div className="flex flex-col gap-1">
            <span className="t-sub font-medium text-slate-600">요율</span>
            <div className="flex gap-1">
              {RATES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setRate(r)
                    setFeeText('')
                  }}
                  aria-pressed={rate === r && !feeText}
                  className={`tap min-h-11 min-w-12 rounded-(--radius-control) border px-2 text-[0.9375rem] font-semibold ${rate === r && !feeText ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}
                >
                  {r}%
                </button>
              ))}
            </div>
          </div>
          <label className="t-sub font-medium text-slate-600">
            성공보수(직접)
            <input inputMode="numeric" value={feeText} onChange={(e) => setFeeText(e.target.value)} placeholder={byRate ? byRate.toLocaleString('ko-KR') : '예: 300만'} className={`mt-1 block w-36 ${inputCls}`} aria-label="성공보수 금액" />
          </label>
          <Button
            size="sm"
            variant="primary"
            disabled={!feeAmount}
            data-testid="apply-fee"
            onClick={() =>
              onUpdate((r) => {
                const withAmount = approved > 0 && approved !== app.approvedAmount ? withApplyResult(r, app.id, 'selected', approved) : r
                return withSuccessFee(withAmount, app.id, feeAmount ?? 0, typed > 0 ? null : rate).record
              }, `성공보수 ${feeAmount ? formatKrw(feeAmount) : ''}을 수금에 걸었습니다 — ${app.executedAmount && app.executedAt ? '지원금이 들어와 지금 받을 돈' : '협약 · 입금 뒤 받을 돈'}`)
            }
          >
            {feeAmount ? `${formatKrw(feeAmount)} 수금에 걸기` : '금액을 적어 주세요'}
          </Button>
        </div>
        <NewsRow today={today} record={record} app={app} kind="selected" publish={publish} onUpdate={onUpdate} />
      </div>
    )
  }
  if (app.status === 'rejected') {
    return (
      <div className="flex flex-col gap-2 border-t border-slate-100 pt-2.5" data-testid="apply-stage" data-stage="rejected">
        <NewsRow today={today} record={record} app={app} kind="rejected" publish={publish} onUpdate={onUpdate} />
      </div>
    )
  }
  return null
}

/** D-153: 고객에게 알리기 — 카톡 문구 복사 · 고객 플랫폼에 연결돼 있으면 고객 화면 소식(한 번만) */
function NewsRow({ record, app, today, kind, publish, onUpdate }: { record: ClientOpsRecord; app: FundingApplication; today: string; kind: ApplyNewsKind; publish?: ((title: string, body: string, result: boolean) => Promise<void>) | null; onUpdate: (change: (r: ClientOpsRecord) => ClientOpsRecord, message: string) => void }) {
  const { showToast } = useToast()
  const [busy, setBusy] = useState(false)
  const news = applyNews(record, app, kind, today)
  const posted = app.newsPosted?.includes(kind) ?? false
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="apply-news" data-kind={kind}>
      <span className="t-sub font-medium text-slate-600">고객에게 알리기</span>
      <Button
        size="sm"
        variant="secondary"
        data-testid="apply-news-copy"
        onClick={async () => showToast((await copyText(news.kakao)) ? '고객에게 보낼 카톡 문구를 복사했습니다' : '복사하지 못했습니다')}
      >
        <Copy aria-hidden="true" className="size-4" /> 카톡 문구
      </Button>
      <SmsButton look="sm" phone={record.contactPhone} text={news.kakao} name={record.companyName} testId="apply-news-sms" />
      {publish &&
        (posted ? (
          <span className="t-sub font-semibold text-success-700" data-testid="apply-news-posted">고객 화면에 올림</span>
        ) : (
          <Button
            size="sm"
            variant="secondary"
            disabled={busy}
            data-testid="apply-news-post"
            onClick={async () => {
              setBusy(true)
              try {
                await publish(news.title, news.body, kind !== 'submitted')
                onUpdate((r) => withFunding(r, app.id, { newsPosted: [...(r.fundingApplications.find((a) => a.id === app.id)?.newsPosted ?? []), kind] }), '고객 화면에 소식을 올렸습니다')
              } catch (cause) {
                showToast(cause instanceof Error ? cause.message : '올리지 못했습니다')
              } finally {
                setBusy(false)
              }
            }}
          >
            <Megaphone aria-hidden="true" className="size-4" /> 고객 화면에 소식 올리기
          </Button>
        ))}
    </div>
  )
}

/** D-153: 지원금이 실제로 들어왔다 — 성공보수가 걸려 있으면 '지금 받을 돈' 이 된다 */
function ExecutedRow({ app, today, onUpdate }: { app: FundingApplication; today: string; onUpdate: (change: (r: ClientOpsRecord) => ClientOpsRecord, message: string) => void }) {
  const [amount, setAmount] = useApproved(app)
  const [date, setDate] = useState(today)
  if (app.executedAmount) {
    return (
      <p className="t-sub font-semibold text-slate-700" data-testid="apply-executed">
        <Wallet aria-hidden="true" className="mr-1 inline size-4 text-success-600" />
        {(() => {
          // D-1065 나눠 들어왔으면 몇 번에 모두 얼마인지 · 마지막에 들어온 날
          const paid = depositsOf(app)
          return paid.length > 1 ? `지원금 입금 ${paid.length}번 · 모두 ${formatKrw(app.executedAmount)} · 마지막 ${md(paid[paid.length - 1].on)}` : `지원금 입금 ${md(app.executedAt)} · ${formatKrw(app.executedAmount)}`
        })()}
      </p>
    )
  }
  const won = wonOf(amount) ?? 0
  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="t-sub font-medium text-slate-600">
        지원금 실제 입금액
        <input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} className={`mt-1 block w-36 ${inputCls}`} aria-label="지원금 실제 입금액" />
      </label>
      <label className="t-sub font-medium text-slate-600">
        입금일
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`mt-1 block ${inputCls}`} aria-label="지원금 입금일" />
      </label>
      <Button
        size="sm"
        variant="secondary"
        disabled={!(won > 0) || !date}
        data-testid="apply-executed-save"
        onClick={() =>
          onUpdate((r) => withApplyExecuted(r, app.id, won, date).record, app.successFeeId ? '지원금 입금 — 성공보수가 지금 받을 돈이 됐습니다' : '지원금 입금을 적었습니다')
        }
      >
        <Wallet aria-hidden="true" className="size-4" /> 입금됐어요
      </Button>
    </div>
  )
}
