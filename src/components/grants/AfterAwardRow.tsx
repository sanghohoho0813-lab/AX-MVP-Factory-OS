/**
 * D-1098 신청 건 › 선정된 뒤 — 평소에는 한 줄(지금 챙길 것 하나), 누르면 날짜 칸.
 * 날짜는 협약서 · 대출 약정서를 보고 사람이 적는다. 규칙은 services/grants/afterAward 한 곳.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronDown, Undo2 } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import type { ClientOpsRecord, FundingAfter, FundingApplication } from '../../types/clientOps'
import { graceEnd, graceYears, isLoanApp, nextAfter, withAfter } from '../../services/grants/afterAward'
import { rateCut } from '../../services/grants/rateCut'
import { daysLeftFrom, dueText } from '../../services/clientOpsAlerts'
import { Button } from '../ui/Button'

const inputCls = 'min-h-11 rounded-(--radius-control) border border-slate-300 px-2.5 py-2 text-[0.9375rem] focus:border-brand-500 focus:outline-none'
const md = (d: string | undefined) => (d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : '')
const full = (d: string, today: string) => `${d.slice(0, 4) === today.slice(0, 4) ? '' : `${d.slice(0, 4)}년 `}${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`

type Save = (patch: Partial<Record<keyof FundingAfter, string | boolean | undefined>>, message: string) => void

/** 날짜 칸 — 지우면 빈다(잘못 적은 날을 지울 수 있게). 알림 띠는 띄우지 않는다(칸에 보이고 '저장했습니다' 가 뜬다) */
function Day({ label, name, value, onDay }: { label: string; name: string; value?: string; onDay: (day: string) => void }) {
  return (
    <label className="t-sub font-medium text-slate-600">
      {label}
      <input
        type="date"
        aria-label={name}
        value={value ?? ''}
        max="2099-12-31"
        onChange={(e) => {
          if (e.target.value === '' || /^20\d{2}-\d{2}-\d{2}$/.test(e.target.value)) onDay(e.target.value)
        }}
        className={`mt-1 block ${inputCls}`}
      />
    </label>
  )
}

function Step({ title, tip, children }: { title: string; tip?: string; children: ReactNode }) {
  return (
    <li className="flex flex-col gap-1.5 py-3 first:pt-0" data-testid="after-step">
      <p className="t-body font-semibold break-keep text-slate-900">{title}</p>
      {tip && <p className="t-sub break-keep text-slate-600">{tip}</p>}
      <div className="flex flex-wrap items-end gap-2">{children}</div>
    </li>
  )
}

const Done = ({ text, onUndo, testId }: { text: string; onUndo: () => void; testId: string }) => (
  <p className="t-body inline-flex min-h-11 items-center gap-2 font-semibold text-success-700" data-testid={testId}>
    <Check aria-hidden="true" className="size-4" /> {text}
    <button type="button" onClick={onUndo} className="tap t-sub inline-flex min-h-11 items-center gap-1 px-1 font-medium text-slate-600 hover:underline">
      <Undo2 aria-hidden="true" className="size-4" /> 되돌리기
    </button>
  </p>
)

export function AfterAwardRow({
  record,
  app,
  today,
  onUpdate,
  nextHref,
}: {
  record: ClientOpsRecord
  app: FundingApplication
  today: string
  onUpdate: (change: (r: ClientOpsRecord) => ClientOpsRecord, message: string) => void
  /** 마친 뒤 이어서 볼 곳(지원사업을 쓰는 계정만) */
  nextHref?: string
}) {
  // 확인할 것 [날짜 적기] 에서 왔으면(?after=<신청 건>) 펼친 채로 그 자리에
  const [params] = useSearchParams()
  const asked = params.get('after') === app.id
  const [open, setOpen] = useState(asked)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (asked) box.current?.scrollIntoView({ block: 'center' })
  }, [asked])
  const f = app.after ?? {}
  const loan = isLoanApp(app)
  const save: Save = (patch, message) => onUpdate((r) => withAfter(r, app.id, patch), message)
  const name = app.programName || '신청 건'

  if (loan === null) {
    return (
      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5" data-testid="after-award" data-kind="ask">
        <p className="t-sub break-keep text-slate-700">선정된 뒤도 챙길게요 — 어떤 돈인가요?</p>
        <Button size="sm" variant="secondary" onClick={() => save({ loan: false }, '지원받은 돈으로 적었어요')} data-testid="after-is-grant">갚지 않는 지원금</Button>
        <Button size="sm" variant="secondary" onClick={() => save({ loan: true }, '갚는 돈으로 적었어요')} data-testid="after-is-loan">갚는 돈(대출)</Button>
      </div>
    )
  }

  const next = nextAfter(app, today)
  const left = next ? daysLeftFrom(today, next.on) : null
  const head = f.closedOn
    ? `결과보고 · 정산까지 마쳤어요(${md(f.closedOn)})`
    : next
      ? `${next.word} ${full(next.on, today)}`
      : loan
        ? '원금은 언제부터 갚나요?'
        : '협약 · 결과보고 날짜를 적어 두세요'
  const cut = rateCut(record, app)
  const years = loan && !f.repayFrom ? graceYears(app) : []

  return (
    <div ref={box} className="flex flex-col gap-2 border-t border-slate-100 pt-2.5" data-testid="after-award" data-kind={loan ? 'loan' : 'grant'}>
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="tap t-body inline-flex min-h-11 min-w-0 flex-1 items-center gap-1.5 text-left break-keep text-slate-800 hover:underline" data-testid="after-open" data-guide="fn-grant-after">
          <span className="min-w-0">
            <span className="font-medium text-slate-600">{loan ? '나온 뒤' : '선정된 뒤'} · </span>
            <span className="font-semibold">{head}</span>
            {next && left !== null && <span className={`ml-1.5 font-semibold whitespace-nowrap ${left < 0 || (next.hard && left <= 7) ? 'text-danger-700' : 'text-slate-600'}`}>{dueText(left)}</span>}
          </span>
          <ChevronDown aria-hidden="true" className={`size-5 shrink-0 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        {f.closedOn && nextHref && (
          <Link to={nextHref} className="tap t-body inline-flex min-h-11 items-center px-1 font-semibold text-brand-700 hover:underline" data-testid="after-next">
            이어서 낼 사업 보기 ›
          </Link>
        )}
      </div>

      {open && loan && (
        <ul className="divide-y divide-slate-100" data-testid="after-steps">
          <Step title="원금 갚기 시작" tip="대출 약정서(상환 일정표)에 적힌 첫 원금 날이에요. 적어 두면 두 달 전부터 챙겨요.">
            <Day label="첫 원금 날" name={`${name} 원금 갚기 시작`} value={f.repayFrom} onDay={(d) => save({ repayFrom: d }, '')} />
            {years.map((y) => {
              const on = graceEnd(app.executedAt, y)
              return on ? (
                <Button key={y} size="sm" variant="secondary" onClick={() => save({ repayFrom: on }, '원금 갚기 시작하는 날을 적었어요 — 약정서와 맞는지 봐 주세요')} data-testid="after-grace">
                  거치 {y}년이면 {full(on, today)}
                </Button>
              ) : null
            })}
          </Step>
          {cut && (
            <Step title={`이자 낮추기 — ${full(cut.on, today)}부터 확인`} tip={`${cut.tip}. 기준은 해마다 공고로 바뀔 수 있어요.`}>
              {null}
            </Step>
          )}
          <li className="py-3" data-testid="after-keep">
            <p className="t-body font-semibold text-slate-900">갚는 동안 지킬 것</p>
            <ul className="t-sub mt-1 flex list-disc flex-col gap-1 pl-5 break-keep text-slate-700">
              <li>신청할 때 적은 용도로만 쓰기 — 다르게 쓰면 일찍 갚아야 할 수 있어요</li>
              <li>대표자 · 회사 이름 · 주소는 바꾸기 전에 빌린 곳에 먼저 묻기</li>
            </ul>
          </li>
        </ul>
      )}

      {open && !loan && (
        <ul className="divide-y divide-slate-100" data-testid="after-steps">
          <Step title="협약 맺기" tip={f.agreedOn ? undefined : '이행보증보험을 요구하는 사업도 있어요 — 협약 안내문을 먼저 보세요.'}>
            {f.agreedOn ? (
              <Done text={`${md(f.agreedOn)} 맺음`} onUndo={() => save({ agreedOn: undefined }, '협약 전으로 되돌렸어요')} testId="after-agreed" />
            ) : (
              <>
                <Day label="언제까지" name={`${name} 협약 마감`} value={f.agreeBy} onDay={(d) => save({ agreeBy: d }, '')} />
                <Button size="sm" variant="secondary" onClick={() => save({ agreedOn: today }, '협약을 맺은 것으로 적었어요')} data-testid="after-agree">맺었어요</Button>
              </>
            )}
          </Step>
          <Step title="회사가 내는 돈">
            {f.ownOn || f.ownNone ? (
              <Done text={f.ownNone ? '내는 돈 없음' : `${md(f.ownOn)} 넣음`} onUndo={() => save({ ownOn: undefined, ownNone: undefined }, '되돌렸어요')} testId="after-owned" />
            ) : (
              <>
                <Day label="언제까지" name={`${name} 회사 부담금`} value={f.ownBy} onDay={(d) => save({ ownBy: d }, '')} />
                <Button size="sm" variant="secondary" onClick={() => save({ ownOn: today }, '회사 부담금을 넣은 것으로 적었어요')} data-testid="after-own">넣었어요</Button>
                <Button size="sm" variant="ghost" onClick={() => save({ ownNone: true }, '회사가 내는 돈이 없는 사업으로 적었어요')} data-testid="after-own-none">없어요</Button>
              </>
            )}
          </Step>
          <Step title="사업기간 · 결과보고" tip={f.closedOn ? undefined : '결과보고 기한은 사업마다 달라요(끝난 뒤 10일 ~ 석 달) — 협약서에서 찾아 적어 주세요.'}>
            <Day label="사업기간 끝" name={`${name} 사업기간 끝`} value={f.endOn} onDay={(d) => save({ endOn: d }, '')} />
            <Day label="결과보고 · 정산" name={`${name} 결과보고 마감`} value={f.reportBy} onDay={(d) => save({ reportBy: d }, '')} />
            {f.closedOn ? (
              <Done text={`${md(f.closedOn)} 마침`} onUndo={() => save({ closedOn: undefined }, '마치기 전으로 되돌렸어요')} testId="after-closed" />
            ) : (
              (f.endOn || f.reportBy) && <Button size="sm" variant="secondary" onClick={() => save({ closedOn: today }, '결과보고 · 정산까지 마친 것으로 적었어요')} data-testid="after-close">다 마쳤어요</Button>
            )}
          </Step>
          {!f.closedOn && (
            <li className="py-3" data-testid="after-keep">
              <p className="t-body font-semibold text-slate-900">끝날 때까지 지킬 것</p>
              <ul className="t-sub mt-1 flex list-disc flex-col gap-1 pl-5 break-keep text-slate-700">
                <li>대표자 · 회사 이름 · 주소 · 사업 계획은 바꾸기 전에 담당 기관에 먼저 묻기 — 사업마다 승인을 받아야 하거나 돈을 돌려낼 수도 있어요</li>
                <li>지원금으로 산 장비는 승인 없이 팔거나 빌려주거나 옮기지 않기</li>
                <li>쓴 돈마다 증빙 모아 두기 — 끝난 뒤에도 5년은 보관</li>
              </ul>
            </li>
          )}
        </ul>
      )}
      {open && (
        <button type="button" onClick={() => save({ loan: !loan }, loan ? '갚지 않는 지원금으로 바꿨어요' : '갚는 돈으로 바꿨어요')} className="tap t-sub min-h-11 self-start px-1 font-medium text-slate-600 hover:underline" data-testid="after-switch">
          {loan ? '갚지 않는 지원금이에요' : '갚는 돈(대출)이에요'}
        </button>
      )}
    </div>
  )
}
