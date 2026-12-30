import { CloudOff } from 'lucide-react'
import type { ReactNode } from 'react'
import { useToolClient } from './toolClientContext'

/**
 * D-1069 업체 목록을 못 읽었을 때 — '아직 업체가 없습니다 · 고객 관리에서 만들어 주세요' 대신.
 * 업체가 있는데 없다고 하면 같은 업체를 또 등록하게 된다. 화면의 다른 칸(직접 적은 숫자 등)은 그대로 두고 이 한 줄만.
 */
export function ClientsMissed({ className = '' }: { className?: string }) {
  const { retryClients } = useToolClient()
  return <ClientsMissedLine onRetry={retryClients} className={className} />
}

/** 틀 밖(고객 관리 옆 목록 · 인사 창 등)에서도 같은 한 줄 */
export function ClientsMissedLine({ onRetry, className = '', children }: { onRetry: () => void; className?: string; /** 그 자리에 맞는 글(없으면 '업체를 지금은 불러오지 못했어요') */ children?: ReactNode }) {
  return (
    <div role="alert" data-testid="clients-missed" className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-(--radius-panel) border border-slate-200 bg-white px-3 py-2 ${className}`}>
      <CloudOff aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
      <p className="t-sub min-w-0 flex-1 break-keep text-slate-700">
        {children ?? (
          <>
            <b className="font-semibold text-slate-900">업체를 지금은 불러오지 못했어요.</b> 지워진 게 아니에요.
          </>
        )}
      </p>
      <button type="button" onClick={onRetry} className="tap t-sub min-h-10 shrink-0 font-semibold text-brand-700 hover:underline" data-testid="clients-missed-retry">
        다시 불러오기
      </button>
    </div>
  )
}
