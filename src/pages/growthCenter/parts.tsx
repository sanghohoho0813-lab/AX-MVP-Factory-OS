/** 성장관리 센터 공용 조각 — 줄 목록 · 한 줄 · 더 보기(토스식: 흰 판 + 얇은 회색 칸막이) */
import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'

export function Row({ label, value, onClick, testId, guide, tone = 'normal' }: { label: string; value: string; onClick: () => void; testId: string; guide?: string; tone?: 'normal' | 'alert' | 'muted' }) {
  return (
    <li>
      <button type="button" onClick={onClick} data-testid={testId} data-guide={guide} className="tap flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-slate-50">
        <span className="t-body min-w-0 flex-1 font-semibold break-keep text-slate-900">{label}</span>
        <span className={`t-sub shrink-0 font-semibold tabular-nums ${tone === 'alert' ? 'text-danger-700' : tone === 'muted' ? 'text-slate-500' : 'text-slate-700'}`}>{value}</span>
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
      </button>
    </li>
  )
}

export function List({ children, testId }: { children: ReactNode; testId?: string }) {
  return (
    <ul className="divide-y divide-slate-100 overflow-hidden rounded-(--radius-panel) border border-slate-200 bg-white" data-testid={testId}>
      {children}
    </ul>
  )
}

export function Line({ label, value, testId }: { label: string; value: string; testId?: string }) {
  return (
    <li className="flex items-center gap-3 px-4 py-3" data-testid={testId}>
      <span className="t-sub min-w-0 flex-1 break-keep text-slate-600">{label}</span>
      <span className="t-sub shrink-0 text-right font-semibold break-keep text-slate-900">{value}</span>
    </li>
  )
}

export function More({ shown, total, onMore }: { shown: number; total: number; onMore: () => void }) {
  if (total <= shown) return null
  return (
    <button type="button" onClick={onMore} data-testid="gc-more" className="tap t-sub mt-2 w-full rounded-(--radius-control) py-2.5 font-semibold text-brand-700 hover:bg-slate-50">
      {total - shown}개 더 보기
    </button>
  )
}

