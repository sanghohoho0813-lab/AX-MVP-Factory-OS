/**
 * D-749 '읽기만' 한 줄 — 구독 고객의 이용 기간이 끝났고 대표가 '기간이 끝나면 읽기만' 을 켰을 때만.
 *  - 모든 화면 맨 위 한 줄: 무엇이 됐는지(읽기만 · 자료는 그대로) + [결제하고 다시 쓰기] → 설정 › 요금제 · 결제.
 *  - 설정 화면 · 결제에서 돌아오는 화면에서는 그리지 않는다(그 화면이 이미 보여 준다).
 *  - 값은 서버(billing_state.locked) 그대로 — 저장 실패 글도 이 값으로 사람 말이 된다(lib/billingLock).
 *  - 대표 · 내부 팀장 · 0040 전 · 로컬 모드는 아무것도 그리지 않는다.
 */
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useCustomerAudience } from '../../config/customerAudience'
import { setBillingLocked } from '../../lib/billingLock'
import { BILLING_CHANGED, loadBillingState } from '../../services/billing'
import { SURVEY_PATH } from '../../services/trialSurvey'
import { useTrialSurvey } from '../../pages/billing/useTrialSurvey'

export function BillingLockLine() {
  const customer = useCustomerAudience()
  const { pathname } = useLocation()
  const [locked, setLocked] = useState(false)
  const survey = useTrialSurvey()
  useEffect(() => {
    if (!customer) {
      setLocked(false)
      setBillingLocked(false)
      return
    }
    let alive = true
    const read = (force: boolean) =>
      void loadBillingState(force).then((s) => {
        if (!alive) return
        const on = !!s && s.required && s.locked
        setLocked(on)
        setBillingLocked(on)
      })
    read(false)
    const on = () => read(true)
    window.addEventListener(BILLING_CHANGED, on)
    return () => {
      alive = false
      window.removeEventListener(BILLING_CHANGED, on)
    }
  }, [customer])
  if (!locked || pathname.startsWith('/settings') || pathname.startsWith('/billing')) return null
  return (
    <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-(--radius-control) border border-slate-200 bg-white px-4 py-2.5" role="status" data-testid="billing-lock-line">
      <p className="t-sub min-w-0 flex-1 basis-56 break-keep text-slate-800">
        <b className="text-danger-700">이용 기간이 끝나 읽기만 돼요</b> — 자료 보기 · 내려받기는 그대로예요.
      </p>
      {/* D-750 아직 결제 전 무료 기간 고객 — 설문에 답하면 그 순간 무료 n일 더(읽기만이 바로 풀림) */}
      {survey?.available && (
        <Link to={SURVEY_PATH} className="t-sub font-semibold whitespace-nowrap text-brand-700 underline" data-testid="billing-lock-survey" data-guide="fn-survey">
          설문 답하고 {survey.days}일 더 쓰기 →
        </Link>
      )}
      <Link to="/settings?focus=billing" className="t-sub font-semibold whitespace-nowrap text-brand-700 underline" data-testid="billing-lock-pay">
        결제하고 다시 쓰기 →
      </Link>
    </div>
  )
}
