/**
 * D-1053 오늘 맨 위 대화창은 화면이 뜬 뒤에 붙는다.
 *
 * 대화창이 알아듣는 말 · 하는 일(길잡이 · 실행)이 오늘 화면에서 받는 양의 40% 였다 — 그것을 다 받기 전에는 오늘 할 일도 안 보였다.
 * 그래서 오늘 화면을 먼저 그리고, 대화창은 같은 자리 · 같은 높이의 칸을 두었다가 바로 이어 붙인다.
 *  - 그 사이에 적은 글 · 누른 [보내기] 는 그대로 이어받는다(한글을 조합하는 중이면 글자가 끝난 뒤에)
 *  - 휴대폰에서 적는 중이면 자판이 닫히지 않게, 보내거나 칸을 벗어날 때 바꾼다
 *  - 못 받았으면(끊김) 적은 글을 둔 채 [다시] 를 보인다
 */
import { useContext, useEffect, useRef, useState, type ComponentType, type KeyboardEvent, type RefObject } from 'react'
import { ArrowUp, Loader2, Mic, Plus } from 'lucide-react'
import { ASK_MAX_CHAT } from '../../services/aiAssist/limits'
import { useHomeAsk } from '../../services/homeAsk/homeAskStore'
import { useCustomerAudience } from '../../config/customerAudience'
import { AuthContext } from '../../auth/authContext'
import { useViewingPilot } from '../../auth/osAccess'
import { useIsPhone } from '../../lib/useIsPhone'
import { keepAskDraft, readAskDraft, readHomeAskBig } from './homeAskBig'
import { IdleChips } from './IdleChips'
import type { HomeAskProps } from './HomeAsk'
import type { HomeSuggestion } from '../../services/homeAsk/homeAsk'

let ready: ComponentType<HomeAskProps> | null = null
let loading: Promise<void> | null = null
/** 한 번 받아 두면 다음부터는 바로 */
function loadHomeAsk(): Promise<void> {
  loading ??= import('./HomeAsk').then(
    (m) => {
      ready = m.HomeAsk
    },
    (cause: unknown) => {
      loading = null
      throw cause
    },
  )
  return loading
}

/** 지난번 대화창 높이(이 기기) — 대화가 남아 있을 때 아래 칸들이 밀려 내려가지 않게 */
const HEIGHT_KEY = 'axmvp.ui.home_ask_h'
function lastHeight(width: number): number {
  try {
    const [w, h] = (localStorage.getItem(HEIGHT_KEY) ?? '').split('x').map(Number)
    return w && h && Math.abs(w - width) <= 8 ? Math.min(h, 1600) : 0
  } catch {
    return 0
  }
}

const touchOnly = () => typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches

export function HomeAskGate(props: Omit<HomeAskProps, 'start'>) {
  const [Real, setReal] = useState<ComponentType<HomeAskProps> | null>(() => ready)
  const [start, setStart] = useState<HomeAskProps['start']>(null)
  const [failed, setFailed] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)

  // 대화창 높이를 남긴다 — 화면을 떠날 때 한 번
  useEffect(() => {
    if (!Real) return
    const el = wrap.current
    const keep = () => {
      try {
        if (el && el.offsetHeight > 0) localStorage.setItem(HEIGHT_KEY, `${el.offsetWidth}x${el.offsetHeight}`)
      } catch {
        /* 다음에 한 번 밀릴 뿐 */
      }
    }
    window.addEventListener('pagehide', keep)
    return () => {
      window.removeEventListener('pagehide', keep)
      keep()
    }
  }, [Real])

  const load = () => {
    setFailed(false)
    return loadHomeAsk().then(
      () => true,
      () => {
        setFailed(true)
        return false
      },
    )
  }

  return (
    <div ref={wrap}>
      {Real ? (
        <Real {...props} start={start} />
      ) : (
        <Waiting
          box={wrap}
          failed={failed}
          load={load}
          suggestions={props.suggestions}
          onReady={(s) => {
            setStart(s)
            // 함수 부품이라 () => 로 감싼다
            setReal(() => ready)
          }}
        />
      )}
    </div>
  )
}

function Waiting({ box, failed, load, suggestions, onReady }: { box: RefObject<HTMLDivElement | null>; failed: boolean; load: () => Promise<boolean>; suggestions: readonly HomeSuggestion[]; onReady: (s: HomeAskProps['start']) => void }) {
  const { turns } = useHomeAsk()
  const customer = useCustomerAudience()
  const phone = useIsPhone()
  const big = readHomeAskBig()
  const talked = turns.length > 0
  const auth = useContext(AuthContext)
  const viewing = useViewingPilot()
  const who = `${auth?.session?.user.id ?? 'local'}|${viewing?.workspaceId ?? ''}`
  const [text, setText] = useState(() => readAskDraft(who))
  const [sent, setSent] = useState(false)
  useEffect(() => keepAskDraft(who, sent ? '' : text), [who, text, sent])
  // 아래 질문을 눌렀으면 그 질문(어느 업체 이야기인지까지)
  const pick = useRef<HomeSuggestion | null>(null)
  const [got, setGot] = useState(false)
  const input = useRef<HTMLTextAreaElement>(null)
  const composing = useRef(false)
  const focused = useRef(false)
  const now = useRef({ text, sent })
  now.current = { text, sent }
  const [minH, setMinH] = useState(0)

  const loadRef = useRef(load)
  loadRef.current = load
  useEffect(() => {
    if (talked) setMinH(lastHeight(box.current?.offsetWidth ?? 0))
    let alive = true
    void loadRef.current().then((ok) => {
      if (alive && ok) setGot(true)
    })
    return () => {
      alive = false
    }
    // 들어올 때 한 번
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const swap = () => {
    if (composing.current) return
    onReady({ text: now.current.text, send: now.current.sent, focus: focused.current, pick: now.current.sent ? pick.current : null })
  }
  useEffect(() => {
    if (!got) return
    // 휴대폰에서 적는 중이면 칸을 바꾸는 순간 자판이 닫힌다 — 보내거나 칸을 벗어날 때까지 기다린다
    if (focused.current && !sent && touchOnly()) return
    swap()
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [got, sent])

  const send = () => {
    if (!text.trim() || sent) return
    setSent(true)
    if (failed) retry()
  }
  const retry = () => {
    void loadRef.current().then((ok) => {
      if (ok) setGot(true)
    })
  }
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      send()
    }
  }

  return (
    <section
      aria-label="무엇이든 물어보기"
      data-testid="home-ask-wait"
      style={minH ? { minHeight: minH } : undefined}
      className={big || talked ? `relative rounded-(--radius-panel) border border-slate-200 bg-white px-3 ${talked ? 'py-5 sm:px-8 sm:py-7' : 'py-4 sm:px-8 sm:py-5'}` : ''}
    >
      {(big || talked) && (
        <div className={talked ? '' : 'flex items-start gap-2 sm:block'}>
          <p className={`leading-snug font-bold break-keep text-slate-900 ${talked ? 'text-center text-[1.2rem] sm:text-[1.55rem]' : 'min-w-0 flex-1 pt-1.5 text-left text-[1.2rem] sm:px-20 sm:pt-0 sm:text-center'}`}>무엇을 도와드릴까요?</p>
          {/* [한 줄로] 자리 — 대화창이 붙을 때 제목이 움직이지 않게 */}
          {!talked && <span aria-hidden="true" className="t-meta invisible inline-flex min-h-11 shrink-0 items-center px-2.5 font-semibold sm:hidden">한 줄로</span>}
        </div>
      )}
      {talked && (
        <p className="t-sub mt-1 text-center break-keep text-slate-500">
          {customer ? '업체 이름과 함께 물어보거나 서류를 올리면 그 업체 자료로 답해요' : '업체 이름과 함께 물어보거나 서류를 올리면 모듈 판정까지 보고 답해요'}
        </p>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          send()
        }}
        className={`relative mx-auto ${talked ? 'mt-4' : big ? 'mt-3' : ''} flex w-full max-w-3xl items-end gap-1 rounded-[26px] sm:min-h-[57.6px] border border-slate-300 bg-white py-1.5 pr-1.5 pl-1.5 shadow-sm focus-within:border-violet-400`}
      >
        <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full text-slate-300">
          <Plus className="size-5" />
        </span>
        <textarea
          ref={input}
          rows={1}
          value={text}
          readOnly={sent}
          maxLength={ASK_MAX_CHAT}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKey}
          onCompositionStart={() => {
            composing.current = true
          }}
          onCompositionEnd={() => {
            composing.current = false
            if (got && !touchOnly()) window.setTimeout(swap, 0)
          }}
          onFocus={() => {
            focused.current = true
          }}
          onBlur={() => {
            focused.current = false
            composing.current = false
            if (got) swap()
          }}
          placeholder={phone ? '무엇이든 물어보세요' : !big && !talked ? '무엇이든 물어보세요 · 업체 이름과 함께' : customer ? '예: 내일 오후 3시 ○○ 미팅 일정에 넣어 줘' : '예: ○○ 1차 미팅 — 무엇을 제안할까?'}
          aria-label="질문"
          className={`t-body min-h-10 w-full min-w-0 flex-1 resize-none ${text ? 'overflow-y-auto' : 'overflow-hidden placeholder-shown:text-ellipsis placeholder-shown:whitespace-nowrap'} bg-transparent px-1.5 py-2 leading-snug text-slate-900 outline-none placeholder:text-slate-400`}
          data-testid="home-ask-wait-input"
        />
        <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full text-slate-300">
          <Mic className="size-5" />
        </span>
        <button type="submit" aria-label="보내기" disabled={!text.trim() || (sent && !failed)} className="tap flex size-10 shrink-0 items-center justify-center rounded-full bg-violet-600 text-white hover:bg-violet-700 disabled:bg-slate-200 disabled:text-slate-400" data-testid="home-ask-wait-send">
          {sent && !failed ? <Loader2 aria-hidden="true" className="size-5 animate-spin" /> : <ArrowUp aria-hidden="true" className="size-5" />}
        </button>
      </form>
      {big && !talked && (
        <IdleChips
          suggestions={suggestions}
          touched={false}
          disabled={sent}
          testId="home-ask-wait-chip"
          onPick={(x) => {
            pick.current = x
            setText(x.text)
            setSent(true)
            if (failed) retry()
          }}
        />
      )}
      {failed && (
        <p className="t-sub mx-auto mt-2 flex w-full max-w-3xl flex-wrap items-center gap-x-2 px-2 break-keep text-slate-600" data-testid="home-ask-wait-failed">
          대화창을 불러오지 못했어요 — 인터넷 연결을 확인해 주세요.
          <button type="button" onClick={retry} className="tap min-h-10 font-semibold text-brand-700 underline" data-testid="home-ask-wait-retry">
            다시 불러오기
          </button>
        </p>
      )}
    </section>
  )
}
