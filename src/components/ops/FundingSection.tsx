import { Suspense, lazy, useEffect, useMemo, useState } from 'react'
import { Landmark, MessageCircleQuestion, Plus } from 'lucide-react'
import { InlineConfirm } from '../ui/InlineConfirm'
import type { ClientOpsRecord, FundingApplication, FundingStatus } from '../../types/clientOps'
import { FUNDING_STATUS_LABEL } from '../../content/clientOpsCatalog'
import { daysLeftFrom, dueText } from '../../services/clientOpsAlerts'
import { formatKrw, formatKrwCompact, wonOf } from '../../lib/format'
import { josa } from '../../lib/josa'
import { withFunding } from '../../services/clientOpsService'
import { openSuccessFees, strandedFee, withoutStranded } from '../../services/grants/applyMoney'
import { generateId } from '../../storage/localStore'
import { depositPatch, depositsOf } from '../../services/grants/deposits'
import { Button } from '../ui/Button'
import { WonInput } from '../ui/WonInput'
import { HelpHeading } from '../ui/fold'
import { Panel } from '../ui/Panel'
import { fundDayShort } from '../../services/fundDay'
import { GrantApplyChecklist } from '../grants/GrantApplyChecklist'
import { ApplyStageBar } from '../grants/ApplyStageBar'
import { AfterAwardRow } from '../grants/AfterAwardRow'
import { RejectRetryRow, RetryOfLine } from '../grants/RejectRetryRow'
import type { GrantNotice } from '../../services/grants/grantMatch'
import type { PlanTab } from '../grants/PlanPrepSheet'
import { matchesFor } from '../../services/grants/grantMatch'
import { profileOfRecord } from '../../services/grants/grantProfile'
import { isRetryable, retryHits } from '../../services/grants/grantRetry'
import { featureUsable, useEntitlements } from '../../lib/entitlementsStore'
import { useGrantNotices } from '../grants/useGrants'

const PlanPrepSheet = lazy(() => import('../grants/PlanPrepSheet').then((m) => ({ default: m.PlanPrepSheet })))

const FUNDING_STATUS_ORDER: FundingStatus[] = [
  'watching',
  'preparing',
  'submitted',
  'reviewing',
  'selected',
  'rejected',
  'given_up',
]

const STATUS_CLASS: Record<FundingStatus, string> = {
  watching: 'border-slate-200 bg-slate-50 text-slate-600',
  // 상태는 뜻대로만 칠한다 — 선정은 초록, 탈락은 회색, 나머지는 무채색·브랜드
  preparing: 'border-brand-200 bg-brand-50 text-brand-700',
  submitted: 'border-slate-200 bg-slate-50 text-slate-600',
  reviewing: 'border-slate-200 bg-slate-50 text-slate-600',
  selected: 'border-success-200 bg-success-50 text-success-700',
  rejected: 'border-slate-200 bg-slate-100 text-slate-500',
  given_up: 'border-slate-200 bg-slate-100 text-slate-500',
}

const dayWord = (d: string) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`

const NO_NOTICES: readonly GrantNotice[] = []

const inputCls =
  'rounded-(--radius-control) border border-slate-300 px-2.5 py-2 text-[0.9375rem] focus:border-brand-500 focus:outline-none'

/** 지울 때 묻는 말 — 걸어 둔 성공보수가 있으면 같이 빠진다고 먼저 말한다 */
function removeAsk(record: ClientOpsRecord, app: FundingApplication): string {
  const fees = openSuccessFees(record, app)
  const sum = fees.reduce((n, f) => n + (f.amount ?? 0), 0)
  return `${josa(app.programName || '이 신청 건', '을/를')} 지울까요?${fees.length ? ` 수금에 걸어 둔 성공보수${sum > 0 ? ` ${formatKrwCompact(sum)}` : ''}도 같이 빠져요` : ''}`
}

/** 날짜 한 칸 — 비우거나 못 읽은 날은 넘기지 않는다 */
function DayField({ label, name, value, max = '2099-12-31', onDay, testId }: { label: string; name: string; value: string | null | undefined; /** 지난 날만 받는 칸 — 안 넘기면 앞날도 */ max?: string; onDay: (day: string) => void; testId: string }) {
  return (
    <label className="text-[0.875rem] font-medium text-slate-600">
      {label}
      <input
        type="date"
        aria-label={name}
        value={value ?? ''}
        max={max}
        onChange={(e) => {
          if (/^20\d{2}-\d{2}-\d{2}$/.test(e.target.value) && e.target.value <= max) onDay(e.target.value)
        }}
        data-testid={testId}
        className={`mt-1 block w-full ${inputCls}`}
      />
    </label>
  )
}

/** 공고의 마감이 바뀌었다 — 적어 둔 마감을 말없이 덮지 않고 맞출지 묻는다(서류 부탁 문구 · 일정이 이 날로 나간다) */
function NoticeDueRow({ app, notice, onUpdate }: { app: FundingApplication; notice: GrantNotice | null; onUpdate: (change: (r: ClientOpsRecord) => ClientOpsRecord, message: string) => void }) {
  if (!notice || notice.deadlineKind === 'always' || !/^\d{4}-\d{2}-\d{2}$/.test(notice.applyEnd)) return null
  const time = notice.applyEndTime ?? ''
  if (notice.applyEnd === app.applyDueDate && time === (app.applyDueTime ?? '')) return null
  const when = `${dayWord(notice.applyEnd)}${time ? ` ${time}` : ''}`
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.9375rem] break-keep text-slate-700" data-testid="fund-notice-due">
      공고에는 마감이 {when}{app.applyDueDate ? `이에요 — 여기에는 ${dayWord(app.applyDueDate)}${app.applyDueTime ? ` ${app.applyDueTime}` : ''}` : '이에요'}
      <Button size="sm" variant="secondary" onClick={() => onUpdate((r) => withFunding(r, app.id, { applyDueDate: notice.applyEnd, applyDueTime: time || undefined }), `마감을 ${josa(when, '으로/로')} 맞췄어요`)} data-testid="fund-notice-due-fix">
        공고대로 맞추기
      </Button>
    </p>
  )
}

function StrandedRow({ record, app, onUpdate }: { record: ClientOpsRecord; app: FundingApplication; onUpdate: (change: (r: ClientOpsRecord) => ClientOpsRecord, message: string) => void }) {
  const left = strandedFee(record, app)
  if (!left) return null
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.9375rem] break-keep text-slate-700" data-testid="fund-stranded">
      걸어 둔 {josa(`성공보수${left.amount > 0 ? ` ${formatKrwCompact(left.amount)}` : ''}`, '이/가')} 아직 수금에 남아 있어요
      <Button size="sm" variant="secondary" onClick={() => onUpdate((r) => withoutStranded(r, app.id), '성공보수를 수금에서 뺐어요')} data-testid="fund-stranded-off">
        수금에서 빼기
      </Button>
    </p>
  )
}

/** 첫 번째 · 두 번째 … (열둘 넘게 나눠 받는 일은 없다 — 넘으면 숫자로) */
const nth = (i: number): string => (['첫', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'][i] ?? String(i + 1)) + (i < 10 ? ' 번째' : '번째')

/** D-1065 첫 입금 줄만 고친다 — 나머지 줄은 그대로(비우면 다음 입금이 첫 입금이 된다) */
function withFirst(app: FundingApplication, patch: { amount?: number; on?: string }): Partial<FundingApplication> {
  const [first, ...more] = depositsOf(app)
  return depositPatch([{ ...first, ...patch }, ...more])
}

/**
 * D-1065 나눠 들어온 돈 — 두 번째 입금부터 한 줄씩(선금 · 잔금 · 시설자금 회차).
 * 예전에는 합계로 고쳐 적을 수밖에 없어, 고객 보고서에 첫날 전액이 들어온 것으로 나가고 두 번째 달에는 '한 일' 이 비었다.
 */
function DepositRows({ app, today, onChange }: { app: FundingApplication; today: string; onChange: (patch: Partial<FundingApplication>) => void }) {
  const rows = depositsOf(app)
  const [adding, setAdding] = useState(false)
  const [amount, setAmount] = useState<number | null>(null)
  const [on, setOn] = useState(today)
  const ready = !!amount && amount > 0 && /^20\d{2}-\d{2}-\d{2}$/.test(on) && on <= today
  const name = app.programName || '정책자금'
  const add = () => {
    if (!ready || !amount) return
    onChange(depositPatch([...rows, { id: generateId(), on, amount }]))
    setAdding(false)
    setAmount(null)
    setOn(today)
  }
  return (
    <div className="flex flex-col gap-1" data-testid="fund-deposits">
      {rows.length > 1 && (
        <ul className="flex flex-col divide-y divide-slate-100 rounded-(--radius-control) border border-slate-200 bg-white px-3">
          {rows.map((d, i) => (
            <li key={d.id} className="flex min-h-11 items-center gap-x-2 text-[0.9375rem] whitespace-nowrap text-slate-700" data-testid="fund-deposit">
              <span className="w-14 shrink-0 text-slate-500">{nth(i)}</span>
              <span>{dayWord(d.on)}</span>
              <span className="ml-auto font-semibold text-slate-900">{formatKrw(d.amount)}</span>
              {i > 0 && (
                <button type="button" className="tap min-h-10 shrink-0 pl-1.5 font-semibold text-slate-500 hover:text-danger-700" onClick={() => onChange(depositPatch(rows.filter((_, j) => j !== i)))} aria-label={`${name} ${nth(i)} 입금 빼기`} data-testid="fund-deposit-off">
                  빼기
                </button>
              )}
            </li>
          ))}
          <li className="flex min-h-11 items-center gap-3 text-[0.9375rem]" data-testid="fund-deposit-sum">
            <span className="w-14 shrink-0 text-slate-500">모두</span>
            <span className="ml-auto font-bold text-slate-900">{formatKrw(app.executedAmount ?? 0)}</span>
          </li>
        </ul>
      )}
      {adding ? (
        <div className="flex flex-wrap items-end gap-2">
          <label className="min-w-40 flex-1 text-[0.875rem] font-medium text-slate-600">
            {nth(rows.length)} 입금액(원)
            <WonInput showRead aria-label={`${name} ${nth(rows.length)} 입금액`} value={amount} placeholder="이번에 들어온 돈만" onValue={setAmount} className={`mt-1 w-full ${inputCls}`} />
          </label>
          <DayField label="들어온 날" name={`${name} ${nth(rows.length)} 입금일`} value={on} max={today} onDay={setOn} testId="fund-deposit-on" />
          <Button size="sm" variant="secondary" disabled={!ready} onClick={add} data-testid="fund-deposit-save">
            적기
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setAdding(false)}>
            취소
          </Button>
        </div>
      ) : (
        <button type="button" onClick={() => setAdding(true)} className="tap inline-flex min-h-10 w-fit items-center text-[0.9375rem] font-semibold text-slate-600 hover:text-brand-700" data-testid="fund-deposit-add">
          + {rows.length > 1 ? '또 들어왔어요' : '나눠 들어왔어요'}
        </button>
      )}
    </div>
  )
}

/** 정책자금·정부지원금은 공고마다 반복 신청하므로 건별로 관리한다 */
export function FundingSection({
  record,
  today,
  onChange,
  onAdd,
  onRemove,
  onToggleDoc,
  docsHref,
  onUpdate,
  feesHref,
  portal,
  workspaceId = null,
  onAsked,
  planNow = '',
  onPlanNow,
}: {
  /** D-1096 ?plan=1 로 들어왔다 — 준비 중인 신청 건의 '신청서 준비' 창을 바로 연다(한 번만) · D-1097 ?plan=talk 이면 접수한 건의 발표 준비부터 */
  planNow?: string
  onPlanNow?: (found: boolean) => void
  /** D-1065 신청 서류를 부탁했다 — 서류함 '요청한 서류' · 확인할 할 일로(업체 화면의 [보냈어요] 와 한 길) */
  onAsked?: (title: string, text: string, due: string) => Promise<string | false>
  /** D-641 이 작업공간의 공고(지원사업 알림을 쓸 수 있는 계정만) — 떨어진 사업이 다시 올라왔는지 본다 */
  workspaceId?: string | null
  portal?: { requested: string[]; request: (items: { title: string; documentType: string }[]) => Promise<number>; publish?: (title: string, body: string, result: boolean) => Promise<void> } | null
  /** D-152: 다음 단계 단추(접수 · 결과 · 성공보수) — 최신 기록 위에서 바꾼다 */
  onUpdate?: (change: (r: ClientOpsRecord) => ClientOpsRecord, message: string) => void
  feesHref?: string
  record: ClientOpsRecord
  today: string
  /** D-151: 공고에서 만든 신청 준비 — 서류함에 없는 서류(신청서 …) 체크 */
  onToggleDoc?: (id: string, label: string, done: boolean) => void
  docsHref?: string
  onChange: (id: string, patch: Record<string, unknown>) => void
  onAdd: (input: Record<string, unknown>) => void | boolean | Promise<boolean>
  onRemove: (id: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ programName: '', institution: '', applyDueDate: '', requestedAmount: '' })

  const apps = [...record.fundingApplications].sort((a, b) => {
    const rank = (s: FundingStatus) => (s === 'selected' || s === 'rejected' || s === 'given_up' ? 1 : 0)
    if (rank(a.status) !== rank(b.status)) return rank(a.status) - rank(b.status)
    return (a.applyDueDate || '9999').localeCompare(b.applyDueDate || '9999')
  })

  // D-641 떨어진 사업이 다시 올라왔나 — 떨어진 건이 있을 때만 공고를 맞춰 본다(지원사업 알림을 못 쓰는 계정은 공고 없음)
  const { ent } = useEntitlements()
  const allNotices = useGrantNotices(workspaceId)
  const notices: readonly GrantNotice[] = featureUsable(ent, 'grants') ? allNotices : NO_NOTICES
  // D-1096 신청서에 쓸 것 여쭙기 · 쓰신 글 점검 — 지원사업을 쓸 수 있는 계정만
  const canPlan = featureUsable(ent, 'grants')
  const [planFor, setPlanFor] = useState<{ id: string; start: PlanTab } | null>(null)
  useEffect(() => {
    if (!planNow) return
    const prep = canPlan ? apps.find((a) => a.docs && (a.status === 'watching' || a.status === 'preparing')) : undefined
    const sent = canPlan ? apps.find((a) => a.status === 'submitted') : undefined
    const talk = planNow === 'talk'
    const to = talk ? (sent ?? prep) : (prep ?? sent)
    if (to) setPlanFor({ id: to.id, start: talk || to === sent ? 'talk' : 'ask' })
    onPlanNow?.(!!to)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 들어온 그때 한 번만(주소 값은 바로 지운다)
  }, [planNow])
  const planApp = planFor ? record.fundingApplications.find((a) => a.id === planFor.id) : undefined
  const hasRejected = record.fundingApplications.some(isRetryable)
  const hits = useMemo(
    () => (hasRejected && notices.length ? retryHits(record, matchesFor(notices, profileOfRecord(record, today), today, { includeUpcoming: true })) : []),
    [hasRejected, notices, record, today],
  )

  const selectedTotal = apps
    .filter((a) => a.status === 'selected')
    .reduce((s, a) => s + (a.approvedAmount ?? 0), 0)

  const [adding, setAdding] = useState(false)
  const submit = async () => {
    if (form.programName.trim() === '' || adding) return
    const n = wonOf(form.requestedAmount) ?? 0
    setAdding(true)
    const ok = await onAdd({
      programName: form.programName.trim(),
      institution: form.institution.trim(),
      applyDueDate: form.applyDueDate,
      requestedAmount: Number.isFinite(n) && n > 0 ? n : null,
      status: 'watching',
    })
    setAdding(false)
    // D-122: 저장이 된 뒤에만 비우고 닫는다
    if (ok === false) return
    setForm({ programName: '', institution: '', applyDueDate: '', requestedAmount: '' })
    setOpen(false)
  }

  return (
    <section aria-labelledby="funding" className="flex flex-col gap-3">
      {planApp && (
        <Suspense fallback={null}>
          <PlanPrepSheet key={planApp.id} record={record} app={planApp} workspaceId={workspaceId} today={today} start={planFor?.start} onClose={() => setPlanFor(null)} />
        </Suspense>
      )}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <HelpHeading id="funding" label="정책자금 · 정부지원금 신청" className="flex items-center gap-2 text-[1.2rem] font-bold text-slate-900">
          <Landmark aria-hidden="true" className="size-5 text-slate-400" />
          정책자금 · 정부지원금 신청
        </HelpHeading>
        <p className="text-[0.9375rem] text-slate-600">
          공고마다 건을 추가하세요.
          {selectedTotal > 0 && (
            <>
              {' '}
              선정 확정 <strong className="text-success-700">{formatKrw(selectedTotal)}</strong>
            </>
          )}
        </p>
      </div>

      <Panel flush>
        {apps.length === 0 ? (
          <p className="px-5 py-6 text-[0.9375rem] text-slate-500">
            아직 등록한 신청 건이 없습니다. 공고를 발견하면 마감일과 함께 추가해 두세요. 마감이 다가오면 알려드립니다.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {apps.map((a) => {
              const left = a.applyDueDate ? daysLeftFrom(today, a.applyDueDate) : null
              const openStage = a.status === 'watching' || a.status === 'preparing'
              const overdue = openStage && left !== null && left < 0
              const soon = openStage && left !== null && left >= 0 && left <= 7
              return (
                <li
                  key={a.id}
                  className={`flex flex-col gap-2.5 px-5 py-4 ${overdue ? 'bg-danger-50/40' : soon ? 'bg-warning-50/40' : ''}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[1rem] font-bold break-keep text-slate-900">
                          {a.programName || '(공고명 없음)'}
                        </span>
                        <span className={`rounded-full border px-2 py-0.5 text-[0.875rem] font-semibold ${STATUS_CLASS[a.status]}`}>
                          {FUNDING_STATUS_LABEL[a.status]}
                        </span>
                        {a.fund && openStage && left === null && fundDayShort(a, today) && (
                          <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[0.875rem] font-bold text-slate-500" data-testid="fund-open-chip">신청 {fundDayShort(a, today)}</span>
                        )}
                        {openStage && left !== null && (
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[0.875rem] font-bold ${
                              left < 0
                                ? 'border-danger-200 bg-danger-100 text-danger-700'
                                : left <= 7
                                  ? 'border-warning-200 bg-warning-100 text-warning-800'
                                  : 'border-slate-200 bg-slate-50 text-slate-500'
                            }`}
                          >
                            신청 {dueText(left)}
                          </span>
                        )}
                      </div>
                      {a.institution && <p className="mt-0.5 text-[0.875rem] text-slate-500">{a.institution}</p>}
                      {a.retryOf && a.status !== 'rejected' && <div className="mt-1"><RetryOfLine record={record} app={a} /></div>}
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        aria-label={`${a.programName} 상태`}
                        value={a.status}
                        onChange={(e) => onChange(a.id, { status: e.target.value })}
                        className={`${inputCls} shrink-0`}
                      >
                        {FUNDING_STATUS_ORDER.map((s) => (
                          <option key={s} value={s}>
                            {FUNDING_STATUS_LABEL[s]}
                          </option>
                        ))}
                      </select>
                      {/* D-122: 한 번에 지우지 않는다 */}
                      <InlineConfirm question={removeAsk(record, a)} onConfirm={() => onRemove(a.id)} />
                    </div>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    {/* D-1080 정책자금은 신청을 받는 날이 정해져 있다 — 다음 달 날짜도 여기에 적으면 일정 · 안내가 따라온다 */}
                    {a.fund && openStage && <DayField label="신청 시작" name={`${a.programName} 신청 시작`} value={a.applyOpenDate} onDay={(applyOpenDate) => onChange(a.id, { applyOpenDate })} testId="fund-open-day" />}
                    <label className="text-[0.875rem] font-medium text-slate-600">
                      {a.fund ? '신청 마지막 날' : '신청 마감'}
                      <input
                        type="date"
                        value={a.applyDueDate}
                        onChange={(e) => onChange(a.id, { applyDueDate: e.target.value })}
                        className={`mt-1 w-full ${inputCls}`}
                      />
                    </label>
                    <label className="text-[0.875rem] font-medium text-slate-600">
                      신청 금액(원)
                      <WonInput settle showRead value={a.requestedAmount} onValue={(won) => onChange(a.id, { requestedAmount: won })} className={`mt-1 w-full ${inputCls}`} />
                    </label>
                    <label className="text-[0.875rem] font-medium text-slate-600">
                      확정 금액(원)
                      <WonInput settle showRead value={a.approvedAmount} onValue={(won) => onChange(a.id, { approvedAmount: won })} className={`mt-1 w-full ${inputCls}`} />
                    </label>
                    {/* D-140: 선정 · 확정이 아니라 실제로 입금(실행)된 돈 — 성공보수 조건(정책자금 N원 이상 조달 시)은 이것으로만 판정 */}
                    <label className="text-[0.875rem] font-medium text-slate-600">
                      {a.moreDeposits?.length ? '첫 번째 입금액(원)' : '실제 입금(실행)액(원)'}
                      <WonInput
                        settle
                        showRead
                        aria-label={`${a.programName || '정책자금'} 실제 입금액`}
                        value={depositsOf(a)[0]?.amount ?? null}
                        placeholder="통장에 들어온 돈"
                        onValue={(won) => onChange(a.id, a.moreDeposits?.length ? withFirst(a, { amount: won ?? 0 }) : { executedAmount: won })}
                        className={`mt-1 w-full ${inputCls}`}
                      />
                    </label>
                    {/* D-1064 며칠 뒤에 적어도 실제 들어온 날로 — 성공보수를 받을 날 · 세금계산서 기한을 이 날로 센다 */}
                    {!!a.executedAmount && <DayField label="입금일" name={`${a.programName || '정책자금'} 입금일`} value={a.executedAt} max={today} onDay={(executedAt) => onChange(a.id, a.moreDeposits?.length ? withFirst(a, { on: executedAt }) : { executedAt })} testId="fund-paid-on" />}
                    <label className="text-[0.875rem] font-medium text-slate-600">
                      메모
                      <input
                        value={a.note}
                        onChange={(e) => onChange(a.id, { note: e.target.value })}
                        className={`mt-1 w-full ${inputCls}`}
                      />
                    </label>
                  </div>

                  {!!a.executedAmount && <DepositRows app={a} today={today} onChange={(patch) => onChange(a.id, patch)} />}

                  {onUpdate && openStage && <NoticeDueRow app={a} notice={notices.find((n) => n.id === a.noticeId) ?? null} onUpdate={onUpdate} />}

                  {a.docs && openStage && onToggleDoc && (
                    <GrantApplyChecklist record={record} app={a} today={today} onToggle={(label, done) => onToggleDoc(a.id, label, done)} docsHref={docsHref} portal={portal} onAsked={onAsked} onPlan={canPlan ? () => setPlanFor({ id: a.id, start: 'ask' }) : undefined} />
                  )}

                  {/* D-1097 접수한 뒤 — 서류 평가 다음은 발표 · 현장 확인(정책자금은 상담 · 현장 실사) */}
                  {canPlan && a.status === 'submitted' && (
                    <button type="button" onClick={() => setPlanFor({ id: a.id, start: 'talk' })} className="tap t-body inline-flex min-h-11 items-center gap-1.5 self-start px-1 font-semibold text-brand-700 hover:underline" data-testid="apply-talk">
                      <MessageCircleQuestion aria-hidden="true" className="size-4" /> {a.fund ? '상담 · 현장 실사' : '발표 · 현장 확인'} 준비 ›
                    </button>
                  )}

                  {/* D-1032 손으로 적은 정책자금 건도 접수 → 결과 → 입금까지 같은 줄로(성공보수 걸기는 공고로 만든 건만 — ApplyStageBar 안에서 가른다 · D-211) */}
                  {onUpdate && <ApplyStageBar record={record} app={a} today={today} onUpdate={onUpdate} feesHref={feesHref ?? '?tab=fees'} publish={portal?.publish ?? null} />}

                  {/* D-1098 선정된 뒤 — 협약 · 회사 부담금 · 결과보고 · 정산(융자는 원금 갚기 시작하는 날) */}
                  {onUpdate && a.status === 'selected' && <AfterAwardRow record={record} app={a} today={today} onUpdate={onUpdate} nextHref={canPlan ? `/grants?view=clients&client=${record.id}` : undefined} />}

                  {/* D-641 떨어진 건 — 까닭 남기기 · 다시 올라온 공고 [신청 준비] */}
                  {onUpdate && a.status === 'rejected' && <RejectRetryRow app={a} today={today} hit={hits.find((h) => h.app.id === a.id) ?? null} onUpdate={onUpdate} />}

                  {/* D-1064 떨어진 건에 남은 성공보수 — 저절로 지우지 않고 여기서 뺀다 */}
                  {onUpdate && <StrandedRow record={record} app={a} onUpdate={onUpdate} />}

                  {/* D-1064 잘못 눌렀다 되돌리거나 며칠 뒤에 적은 날짜를 고칠 수 있게 */}
                  {(a.submittedAt || a.resultAt) && (
                    <div className="flex flex-wrap items-end gap-2" data-testid="fund-days">
                      {a.submittedAt && !openStage && <DayField label="접수한 날" name={`${a.programName} 접수한 날`} value={a.submittedAt} max={today} onDay={(submittedAt) => onChange(a.id, { submittedAt })} testId="fund-submitted-on" />}
                      {a.resultAt && (a.status === 'selected' || a.status === 'rejected') && <DayField label="결과 나온 날" name={`${a.programName} 결과 나온 날`} value={a.resultAt} max={today} onDay={(resultAt) => onChange(a.id, { resultAt })} testId="fund-result-on" />}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}

        <div className="border-t border-slate-100 px-5 py-4">
          {open ? (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
              <label className="text-[0.875rem] font-medium text-slate-600 lg:col-span-2">
                사업·공고명
                <input
                  autoFocus
                  value={form.programName}
                  onChange={(e) => setForm({ ...form, programName: e.target.value })}
                  placeholder="예: 청년창업사관학교"
                  className={`mt-1 w-full ${inputCls}`}
                />
              </label>
              <label className="text-[0.875rem] font-medium text-slate-600">
                기관
                <input
                  value={form.institution}
                  onChange={(e) => setForm({ ...form, institution: e.target.value })}
                  placeholder="예: 중진공"
                  className={`mt-1 w-full ${inputCls}`}
                />
              </label>
              <label className="text-[0.875rem] font-medium text-slate-600">
                신청 마감
                <input
                  type="date"
                  value={form.applyDueDate}
                  onChange={(e) => setForm({ ...form, applyDueDate: e.target.value })}
                  className={`mt-1 w-full ${inputCls}`}
                />
              </label>
              <div className="flex gap-2">
                <Button variant="primary" onClick={() => void submit()} disabled={form.programName.trim() === '' || adding}>
                  추가
                </Button>
                <Button variant="secondary" onClick={() => setOpen(false)}>
                  취소
                </Button>
              </div>
            </div>
          ) : (
            <Button variant="secondary" onClick={() => setOpen(true)}>
              <Plus aria-hidden="true" className="size-4" />
              신청 건 추가
            </Button>
          )}
        </div>
      </Panel>
    </section>
  )
}
