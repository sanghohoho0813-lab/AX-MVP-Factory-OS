/**
 * 설정 › 시스템 — 중앙 성장관리 센터로 가는 줄 하나(G6-6 · 대표만).
 * 팀장 · 구독 고객 · 대표가 팀장 화면을 보는 중에는 그리지 않는다(센터 화면 · 서버도 따로 막는다).
 */
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { useCustomerViewAllowed } from '../customerViewAccess'

export function GrowthCenterEntry() {
  const allowed = useCustomerViewAllowed()
  if (!allowed) return null
  return (
    <Link
      to="/growth-center"
      data-testid="growth-center-entry"
      data-guide="fn-growth-center"
      className="tap flex items-center gap-3 rounded-(--radius-panel) border border-slate-200 bg-white px-4 py-3.5 hover:bg-slate-50"
    >
      <span className="min-w-0 flex-1">
        <span className="t-body block font-semibold text-slate-900">기업성장관리 센터</span>
        <span className="t-sub block break-keep text-slate-600">공고 수집 · 추천 승인 · 연결된 AX</span>
      </span>
      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
    </Link>
  )
}
