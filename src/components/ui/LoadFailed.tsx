import { CloudOff } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Button } from './Button'

/**
 * D-1068 처음 읽기에 실패했을 때 — '등록된 업체가 없습니다 · 0원' 대신.
 * 업체가 다 지워진 줄 알고 다시 등록하지 않게, 지워진 것이 아니라고 먼저 말한다. 인터넷이 돌아오면 저절로 한 번 더 읽는다.
 */
export function LoadFailed({ title, busy = false, onRetry }: { /** 화면 이름(머리를 따로 그리지 않는 화면만) */ title?: string; busy?: boolean; onRetry: () => void }) {
  const retry = useRef(onRetry)
  retry.current = onRetry
  useEffect(() => {
    const again = () => retry.current()
    window.addEventListener('online', again)
    return () => window.removeEventListener('online', again)
  }, [])
  return (
    <div className="flex flex-col gap-4">
      {title && <h1 className="t-page text-slate-900">{title}</h1>}
      <section role="alert" data-testid="load-failed" className="flex flex-col items-center gap-3 rounded-(--radius-panel) border border-slate-200 bg-white px-5 py-10 text-center">
        <CloudOff aria-hidden="true" className="size-8 text-slate-400" />
        <p className="t-section break-keep text-slate-900">지금은 불러오지 못했어요</p>
        <p className="t-body max-w-md break-keep text-slate-600">적어 두신 것이 지워진 게 아니에요. 인터넷이나 서버가 잠깐 끊긴 것 같아요.</p>
        <Button variant="primary" className="min-h-11" disabled={busy} onClick={onRetry} data-testid="load-failed-retry">
          {busy ? '불러오는 중…' : '다시 불러오기'}
        </Button>
      </section>
    </div>
  )
}
