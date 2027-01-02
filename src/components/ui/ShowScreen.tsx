/**
 * D-1137 고객과 같이 보는 화면 — 고객용 종이만 화면 가득 크게.
 *
 *  - 미팅 자리에서 업무 화면을 그대로 돌려 보이면 수수료 · 메모 · '나만 보기' · 다른 고객 이름이 같이 보인다. 이 화면에는 종이 말고 아무것도 없다.
 *  - 닫기는 **두 번** — 고객이 화면을 만지다 한 번 눌러도 업무 화면이 나오지 않는다(뒤로 가기 · Esc 도 같다).
 *  - 보는 동안 화면이 꺼지지 않게(되는 기기만) · 이 기기 알림은 닫은 뒤에(lib/showing).
 *  - 넘기기: [다음] · 키보드 ← → · 발표용 리모컨(PageDown — 끝까지 내려간 뒤에는 다음 장).
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useBackToClose } from '../../lib/backToClose'
import { useEscToClose } from '../../lib/escStack'
import { startShowing } from '../../lib/showing'

export interface ShowPage {
  key: string
  title: string
  node: ReactNode
}

const ZOOM_KEY = 'axmvp.show.zoom'
const ZOOM_MIN = 0.8
const ZOOM_MAX = 2
/** 태블릿 · 노트북은 둘이 같이 보니 크게, 휴대폰은 폭이 좁아 그대로 */
const baseZoom = (): number => (window.innerWidth >= 1100 ? 1.35 : window.innerWidth >= 700 ? 1.15 : 1)
function savedZoom(): number {
  try {
    const n = Number(localStorage.getItem(ZOOM_KEY))
    return n >= ZOOM_MIN && n <= ZOOM_MAX ? n : 0
  } catch {
    return 0
  }
}

export function ShowScreen({ company, pages, onClose }: { company: string; pages: readonly ShowPage[]; onClose: () => void }) {
  const [at, setAt] = useState(0)
  const [asked, setAsked] = useState(false)
  const [zoom, setZoom] = useState(() => savedZoom() || baseZoom())
  const panel = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const page = pages[Math.min(at, pages.length - 1)]

  const close = useCallback(() => {
    if (asked) onClose()
    else setAsked(true)
  }, [asked, onClose])
  useEffect(() => {
    if (!asked) return
    const t = window.setTimeout(() => setAsked(false), 3000)
    return () => window.clearTimeout(t)
  }, [asked])
  useBackToClose(true, close)
  useEscToClose(true, close)

  useEffect(() => {
    panel.current?.focus()
    const stop = startShowing()
    let wake: { release: () => Promise<void> } | null = null
    let alive = true
    const hold = async () => {
      try {
        const wl = (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock
        if (!wl || document.visibilityState !== 'visible') return
        const got = await wl.request('screen')
        if (alive) wake = got
        else void got.release()
      } catch {
        /* 안 되는 기기 — 화면이 꺼질 수 있다 */
      }
    }
    void hold()
    // 다른 앱에 다녀오면 풀린다
    document.addEventListener('visibilitychange', hold)
    return () => {
      alive = false
      stop()
      document.removeEventListener('visibilitychange', hold)
      void wake?.release().catch(() => undefined)
    }
  }, [])

  const go = useCallback(
    (d: number) => {
      setAt((i) => Math.max(0, Math.min(pages.length - 1, i + d)))
      body.current?.scrollTo({ top: 0 })
    },
    [pages.length],
  )
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = body.current
      if (e.key === 'ArrowRight') go(1)
      else if (e.key === 'ArrowLeft') go(-1)
      else if (e.key === 'PageDown' && el) {
        e.preventDefault()
        if (el.scrollTop + el.clientHeight >= el.scrollHeight - 8) go(1)
        else el.scrollBy({ top: el.clientHeight * 0.85 })
      } else if (e.key === 'PageUp' && el) {
        e.preventDefault()
        if (el.scrollTop <= 8) go(-1)
        else el.scrollBy({ top: -el.clientHeight * 0.85 })
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [go])

  const size = (d: number) =>
    setZoom((z) => {
      const n = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round((z + d) * 100) / 100))
      try {
        localStorage.setItem(ZOOM_KEY, String(n))
      } catch {
        /* 기억만 못 한다 */
      }
      return n
    })

  const btn = 'tap flex min-h-12 min-w-12 cursor-pointer items-center justify-center rounded-(--radius-control) text-slate-700 hover:bg-slate-100 disabled:cursor-default disabled:text-slate-300 disabled:hover:bg-transparent'
  return createPortal(
    <div ref={panel} role="dialog" aria-modal="true" aria-label={`${company} — 같이 보는 화면`} tabIndex={-1} data-testid="show-screen" className="no-print fixed inset-0 z-[80] flex flex-col bg-white outline-none">
      <div className="flex shrink-0 items-center gap-1 border-b border-slate-200 px-3 pt-[env(safe-area-inset-top,0px)] sm:px-5">
        <p className="t-sub min-w-0 flex-1 truncate font-semibold text-slate-600">{company}</p>
        <button type="button" onClick={() => size(-0.15)} disabled={zoom <= ZOOM_MIN} aria-label="글자 작게" data-testid="show-smaller" className={`${btn} text-[0.875rem] font-semibold`}>
          가
        </button>
        <button type="button" onClick={() => size(0.15)} disabled={zoom >= ZOOM_MAX} aria-label="글자 크게" data-testid="show-bigger" className={`${btn} text-[1.2rem] font-bold`}>
          가
        </button>
        <button type="button" onClick={close} aria-label={asked ? '한 번 더 누르면 닫혀요' : '닫기'} data-testid="show-close" className={`${btn} t-sub gap-1.5 px-2 font-semibold whitespace-nowrap`}>
          {asked && <span role="status">한 번 더 누르면 닫혀요</span>}
          <X aria-hidden="true" className="size-5" />
        </button>
      </div>
      <div ref={body} className="min-h-0 flex-1 overflow-auto overscroll-contain bg-slate-100" data-testid="show-body">
        <div key={page.key} className="mx-auto my-0 w-full max-w-[820px] bg-white px-4 py-5 text-slate-900 sm:my-5 sm:px-10 sm:py-8 [&>*]:!p-0" style={{ zoom }} data-testid="show-page" data-key={page.key}>
          {page.node}
        </div>
      </div>
      {pages.length > 1 && (
        <div className="flex shrink-0 items-center gap-2 border-t border-slate-200 px-3 pb-[env(safe-area-inset-bottom,0px)] sm:px-5">
          <button type="button" onClick={() => go(-1)} disabled={at === 0} data-testid="show-prev" className={`${btn} t-body gap-1 px-2 font-semibold`}>
            <ChevronLeft aria-hidden="true" className="size-5" /> 이전
          </button>
          <p className="t-body min-w-0 flex-1 truncate text-center font-semibold text-slate-800" data-testid="show-title">
            {page.title} <span className="t-sub font-normal text-slate-500 tabular-nums">{at + 1}/{pages.length}</span>
          </p>
          <button type="button" onClick={() => go(1)} disabled={at >= pages.length - 1} data-testid="show-next" className={`${btn} t-body gap-1 px-2 font-semibold`}>
            다음 <ChevronRight aria-hidden="true" className="size-5" />
          </button>
        </div>
      )}
    </div>,
    document.body,
  )
}
