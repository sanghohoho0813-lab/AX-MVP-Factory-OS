/**
 * D-750 설문 상태 한 곳 — 구독 고객만 서버(0041 trial_survey_state)에 묻는다. 결제 · 설문이 바뀌면(BILLING_CHANGED) 다시 읽는다.
 * 대표 · 내부 팀장 · 로컬 모드 · 0041 전이면 늘 null(아무것도 그리지 않는다).
 */
import { useEffect, useState } from 'react'
import { useCustomerAudience } from '../../config/customerAudience'
import { BILLING_CHANGED } from '../../services/billing'
import { loadSurveyState, type SurveyState } from '../../services/trialSurvey'

export function useTrialSurvey(): SurveyState | null {
  const customer = useCustomerAudience()
  const [s, setS] = useState<SurveyState | null>(null)
  useEffect(() => {
    if (!customer) {
      setS(null)
      return
    }
    let alive = true
    const read = (force: boolean) =>
      void loadSurveyState(force).then((v) => {
        if (alive) setS(v)
      })
    read(false)
    const on = () => read(true)
    window.addEventListener(BILLING_CHANGED, on)
    return () => {
      alive = false
      window.removeEventListener(BILLING_CHANGED, on)
    }
  }, [customer])
  return customer ? s : null
}
