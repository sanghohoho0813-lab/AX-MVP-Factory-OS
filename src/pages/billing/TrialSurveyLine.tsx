/**
 * D-750 '설문 5개에 답하면 무료 7일 더 →' 한 줄 — 설문 대상(무료 기간 · 결제 전 · 아직 안 함)인 구독 고객에게만.
 *  - inside: 요금제 · 결제 칸 안에서(테두리 없이 한 줄)
 *  - 따로: 결제 칸이 없을 때(결제 받기 꺼짐) 설정에 흰 상자 한 줄 — 결제 칸이 보이면 그 칸 안에 그리므로 여기서는 그리지 않는다.
 *  - 이미 답했으면 '무료 기간이 M월 D일까지로 늘었어요' 한 줄(그 화면에서 막 끝냈을 때만 — 설정에서는 숨김).
 */
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { loadBillingState, showBillingPanel } from '../../services/billing'
import { SURVEY_PATH, surveyOfferText } from '../../services/trialSurvey'
import { useTrialSurvey } from './useTrialSurvey'

export function TrialSurveyLine({ inside = false }: { inside?: boolean }) {
  const s = useTrialSurvey()
  const [billingShown, setBillingShown] = useState<boolean | null>(inside ? true : null)
  useEffect(() => {
    if (inside || !s?.available) return
    let alive = true
    void loadBillingState().then((b) => {
      if (alive) setBillingShown(showBillingPanel(b))
    })
    return () => {
      alive = false
    }
  }, [inside, s?.available])
  if (!s?.available) return null
  if (!inside && billingShown !== false) return null
  const link = (
    <Link to={SURVEY_PATH} className="t-sub font-semibold break-keep text-brand-700 underline" data-testid="survey-offer" data-guide="fn-survey">
      {surveyOfferText(s)} →
    </Link>
  )
  if (inside) return <p className="mt-2">{link}</p>
  return (
    <div className="rounded-(--radius-control) border border-slate-200 bg-white px-4 py-3" data-testid="survey-offer-box">
      {link}
    </div>
  )
}
