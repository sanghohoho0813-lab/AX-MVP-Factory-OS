/**
 * D-1048 새 버전이 올라왔는데 적던 글이 있을 때 — 저절로 새로 고치지 않고 한 줄로 알린다.
 * 단추 하나로 적던 글을 복사한 뒤 새로 고친다(붙여 넣기만 하면 되게). 평소에는 아무것도 그리지 않는다.
 */
import { useEffect, useState, useSyncExternalStore } from 'react'
import { RefreshCw } from 'lucide-react'
import { copyText } from '../../lib/copyText'
import { showingHere, watchShowing } from '../../lib/showing'
import { NEW_VERSION_EVENT, typedTexts } from '../../lib/staleChunk'

export function NewVersionBar() {
  const [on, setOn] = useState(false)
  useEffect(() => {
    const show = () => setOn(true)
    window.addEventListener(NEW_VERSION_EVENT, show)
    return () => window.removeEventListener(NEW_VERSION_EVENT, show)
  }, [])
  // 고객과 같이 보는 화면 위에는 뜨지 않는다 — 닫으면 그때 보인다
  const showing = useSyncExternalStore(watchShowing, showingHere)
  if (!on || showing) return null
  const renew = async () => {
    const text = typedTexts().join('\n\n')
    if (text && !(await copyText(text)) && !window.confirm('적던 글을 복사하지 못했어요. 그래도 새로 고칠까요?')) return
    window.location.reload()
  }
  return (
    <div role="alert" className="fixed inset-x-3 top-16 z-[95] mx-auto flex max-w-lg flex-wrap items-center gap-2 rounded-(--radius-panel) border border-slate-300 bg-white px-4 py-3 shadow-lg" data-testid="new-version">
      <p className="t-sub min-w-0 flex-1 basis-56 break-keep text-slate-800">새 버전이 올라와 지금 화면에서는 저장이 안 돼요. 적던 글을 복사해 두고 새로 열게요.</p>
      <button type="button" onClick={() => void renew()} className="tap t-sub inline-flex min-h-11 items-center gap-1.5 rounded-(--radius-control) bg-brand-600 px-3 font-semibold text-white hover:bg-brand-700" data-testid="new-version-go">
        <RefreshCw aria-hidden="true" className="size-4" /> 복사하고 새로 고침
      </button>
    </div>
  )
}
