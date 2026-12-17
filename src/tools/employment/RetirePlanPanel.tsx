/**
 * 정년 도래 예정 — 4대보험 명부 진단 결과 아래 한 판.
 *
 * 앞으로 5년 안에 정년에 이르는 직원 · 예정일 · 사전 준비 · 다음 상담 권장일. 계산은 lib/retirePlan.ts 한 곳 — 이 화면은 그리기만 한다.
 * 회사 정년을 모르면 '참고' 라고 밝힌다. 받는다고 말하지 않고 금액을 적지 않는다. 준비 안내는 복사만 한다(보내지 않는다).
 */
import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Badge, Disclosure, Surface } from '../../components/ui/primitives'
import { fD } from './lib/dates'
import { retirePrepText, type RetirePerson, type RetirePlan } from './lib/retirePlan'

const FIRST = 5

/** 남은 기간 — 100일 안은 D-n, 그 뒤는 'n년 n개월 뒤' */
function leftText(days: number): string {
  if (days <= 0) return 'D-Day'
  if (days <= 100) return `D-${days}`
  const months = Math.round(days / 30.44)
  const y = Math.floor(months / 12)
  const m = months % 12
  return `${[y > 0 ? `${y}년` : '', m > 0 ? `${m}개월` : ''].filter(Boolean).join(' ')} 뒤`
}

function Row({ p }: { p: RetirePerson }) {
  const flags = [
    p.tenure === 'short' ? '정년 전 근속 2년 미만 — 대상이 아닐 수 있어요' : '',
    p.tenure === 'unknown' ? '입사일 확인' : '',
    p.relCheck ? '대표 · 임원 · 특수관계 확인' : '',
    p.noEi ? '고용보험 미가입으로 보임 — 대상이 아닐 수 있어요' : '',
  ].filter(Boolean)
  return (
    <li className="flex flex-col gap-0.5 rounded-(--radius-control) border border-slate-200 bg-white p-3" data-testid="retire-row" data-band={p.band} data-tenure={p.tenure}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Badge tone={p.band === 'soon' ? 'warning' : 'neutral'}>{p.band === 'soon' ? '1년 안' : '5년 안'}</Badge>
        <b className="t-sub min-w-0 break-all text-slate-900">{p.name}</b>
        <span className="t-sub break-keep tabular-nums text-slate-700" data-testid="retire-date">
          정년 도래 예정 {fD(p.reachDate)} · {leftText(p.daysLeft)}
        </span>
      </div>
      {flags.length > 0 && <p className="t-meta break-keep text-amber-700">{flags.join(' · ')}</p>}
    </li>
  )
}

export function RetirePlanPanel({ plan, company, hasClient }: { plan: RetirePlan; company: string; hasClient: boolean }) {
  const [more, setMore] = useState(false)
  const [copied, setCopied] = useState<'' | 'ok' | 'fail'>('')
  // 볼 것이 하나도 없으면(도래 예정 0 · 이미 이른 사람 0 · 생년월일 모르는 사람 0) 판을 그리지 않는다
  if (!plan.people.length && !plan.reached && !plan.unknownBirth) return null
  const counted = plan.soon + plan.later
  const shown = more ? plan.people : plan.people.slice(0, FIRST)
  const prep = retirePrepText(company, plan)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prep)
      setCopied('ok')
    } catch {
      setCopied('fail')
    }
    window.setTimeout(() => setCopied(''), 2500)
  }
  return (
    <div data-testid="retire-panel" data-basis={plan.basis}>
      <Surface className="flex flex-col gap-3 p-4 sm:p-5">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="t-card font-bold break-keep text-slate-900">정년 도래 예정(앞으로 5년)</span>
            {plan.soon > 0 && <Badge tone="warning">1년 안 {plan.soon}</Badge>}
            {counted > 0 && <Badge>5년 안 {counted}</Badge>}
          </div>
          <span className={`t-sub break-keep ${plan.basis === 'rule' ? 'text-slate-600' : 'font-semibold text-amber-700'}`} data-testid="retire-basis">
            {plan.basisText}
            {plan.basis !== 'rule' && !hasClient ? ' · 업체를 고르면 그 업체의 정년 규정으로 셉니다' : ''}
          </span>
          <span className="t-sub break-keep text-slate-600">정년 전에 계속고용제도를 준비해야 고령자 계속고용장려금 대상이 됩니다. 나이로 본 예정일이고, 받을 수 있는지는 아래 확인을 거쳐야 알아요.</span>
        </div>
        {plan.people.length === 0 ? (
          <p className="t-sub break-keep text-slate-600" data-testid="retire-empty">
            {plan.steps[0]}
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {shown.map((p) => (
              <Row key={p.key} p={p} />
            ))}
          </ul>
        )}
        {plan.consult && (
          <p className="t-sub break-keep text-slate-800" data-testid="retire-consult">
            <b>다음 상담 권장 {plan.consult.now ? '지금' : fD(plan.consult.date)}</b> — {plan.consult.why}
          </p>
        )}
        {plan.people.length > 0 && (
          <>
            <Disclosure title="사전 준비 · 확인할 것" hint={`준비 ${plan.steps.length} · 확인 ${plan.asks.length}`}>
              <div className="flex flex-col gap-2 pt-1" data-testid="retire-steps">
                <ol className="flex flex-col gap-0.5">
                  {plan.steps.map((s, i) => (
                    <li key={s} className="t-sub break-keep text-slate-700">
                      {i + 1}. {s}
                    </li>
                  ))}
                </ol>
                <ul className="flex flex-col gap-0.5">
                  {plan.asks.map((a) => (
                    <li key={a} className="t-sub break-keep text-slate-600">
                      · {a}
                    </li>
                  ))}
                </ul>
              </div>
            </Disclosure>
            <div className="flex flex-wrap items-center gap-2">
              {plan.people.length > FIRST && !more && (
                <Button variant="secondary" size="sm" onClick={() => setMore(true)} data-testid="retire-more">
                  {plan.people.length - FIRST}명 더 보기
                </Button>
              )}
              <Button size="sm" onClick={() => void copy()} data-testid="retire-copy">
                {copied === 'ok' ? <Check aria-hidden="true" className="size-4" /> : <Copy aria-hidden="true" className="size-4" />}
                {copied === 'ok' ? '복사됨' : '준비 안내 복사'}
              </Button>
              <span className="t-meta break-keep text-danger-700" role="status" aria-live="polite">
                {copied === 'fail' ? '복사하지 못했어요 — 브라우저의 복사 허용을 확인해 주세요' : ''}
              </span>
            </div>
          </>
        )}
        <p className="t-meta break-keep text-slate-400">
          {plan.flagged > 0 ? `표시한 ${plan.flagged}명(대표 · 근속 · 고용보험 확인)은 수와 상담일에서 뺐어요. ` : ''}
          {plan.reached > 0 ? `이미 정년 나이에 이른 재직자 ${plan.reached}명은 위 미청구 지원금 발굴에서 봅니다. ` : ''}
          {plan.unknownBirth > 0 && plan.people.length > 0 ? `생년월일을 몰라 보지 못한 직원 ${plan.unknownBirth}명. ` : ''}
          예정일은 만 {plan.retireAge}세가 되는 날입니다(회사 규정의 퇴직일이 그 달 말 · 연말이면 그날). 다음 상담일은 권장일이고 공식 기한이 아닙니다.
          {plan.source ? ` 기준: ${plan.source}` : ''}
        </p>
      </Surface>
    </div>
  )
}
