/**
 * AI 도우미 (D-239) — 화면마다 '이 화면이 왜 있는가' 에 맞춘 질문 단추. 타자 없이 눌러서 묻는다.
 *
 *   bar    화면 위 보라색 띠: [AI 도우미] + 자주 쓰는 질문 단추 2~3개(누르면 바로 답) · 고른 모델
 *   button 머리줄 단추 하나 — 누르면 질문 단추 판
 *
 * 누르면 그 화면 자료를 작은 묶음으로 만들어(사람 이름 · 연락처 빼고) 서버 함수(/api/ai-assist)로 보낸다.
 * 브라우저는 AI 공급자를 직접 부르지 않는다. 대표 계정에서만 보인다(팀장 화면 · 팀장 보기에는 없음).
 * 기본 모델은 Gemini 의 가장 싼 모델 — 판 안 '모델 바꾸기' 에서 GPT · Claude 로 바꿀 수 있다(이 브라우저에 기억).
 * D-629 대표 화면의 기본은 '자동' — 물음은 가장 싼 모델 · 일을 시킬 때는 좋은 모델(요청마다 callAssist 가 정한다). 고른 모델이 있으면 그 모델 그대로.
 *
 * D-241 답은 다음 단계로 이어진다 — 대표: "열어보기를 누르면 진짜 뭔가 열리던지 뭔가 기록이 되든지 해야".
 *   - 번호 단추는 무엇이 열리는지 이름으로(업체 열기 · 공고 보기 …). 지금 보고 있는 화면과 같으면 내지 않는다.
 *   - [할 일로 넣기] — 업무 일기 할 일로(업체 번호면 그 업체에 · 언제가 있으면 그날 기한) → 오늘 · 달력에 보인다.
 *   - 화면이 붙이는 단추(itemActions · resultActions) — 예: 마케팅 [내 콘텐츠에 담기] · [이 기획으로 대본 끝까지].
 *   - [더 잘 쓰는 모델로 다시] — 같은 회사의 한 단계 위 모델로 이번 한 번만.
 *
 * D-628 PC(1024~)에서는 판이 화면을 덮지 않고 오른쪽 판(SideDock)의 [대화] 자리에 뜬다 — 가운데 화면을 보면서 묻는다.
 *   - 화면 머리의 도우미(inline 이 아닌 것)는 그 화면의 대화창으로 알린다: 그 화면에 다른 대화창이 없으면 오른쪽 판을 열 때 이 도우미가 보인다.
 *   - dock="auto"(마케팅 유튜브 · 스레드 · 릴스) — 붙일 폭이 되면 저절로 열리고 오른쪽 끝 [대화] 단추가 생긴다. 처음은 [대화 시작] 카드.
 *   - 휴대폰 · 창 · 카드 안(inline)은 예전처럼 아래에서 올라오는 판.
 */
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { InPageTools, MENU_ROW, useInPageTools } from '../layout/PageTools'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Loader2, Sparkles } from 'lucide-react'
import { useCustomerAudience } from '../../config/customerAudience'
import { useAiAssistAccess } from '../../auth/ownerAiAccess'
import { fetchAssistStatus, peekAssistStatus } from '../../services/aiAssist/client'
import type { AssistStatus } from '../../services/aiAssist/client'
import { askPresetOf, presetsShown } from '../../services/aiAssist/presets'
import type { AssistPage, AssistPreset } from '../../services/aiAssist/presets'
import { CHOICE_EVENT, historyOf, readChoice, saveChoice } from '../../services/aiAssist/store'
import { type AiChoice } from '../../services/aiAssist/store'
import { ModelPicker } from './ModelPicker'
import { ChatStartCard, PageChat } from '../chat/PageChat'
import { closeAssistInDock, closePageDock, nextPageChatKey, openAssistInDock, startPageChat, usePageChat } from '../../lib/pageChat'
import { useChatAutoOpen } from '../../lib/useChatFirst'
import { liveScreenAi, onScreenAi } from '../../services/aiAssist/screenBus'

import { ASK_FIRST, type AiAssistProps } from './assistTypes'
import type { AssistPanel as PanelType } from './AiAssistPanel'

export type { AiAssistProps, AssistActionResult, AssistCtx, AssistItemAction, AssistResultAction } from './assistTypes'

// D-1055 판은 열 때 받는다(말 길잡이 · 파일 읽기까지 딸려 온다) — 단추만 화면과 함께
const loadPanel = () => import('./AiAssistPanel')
const AssistPanel = lazy(() => loadPanel().then((m) => ({ default: m.AssistPanel })))

/** 서버 상태를 못 받았을 때 보일 기본 이름(서버 목록이 오면 그것으로) */
const FALLBACK_DEFAULT: AiChoice = { provider: 'gemini', model: 'gemini-3.1-flash-lite' }

/** 답 항목에 [할 일로 넣기] 를 붙일 화면 — 일하는 화면만(마케팅 · 홍보 글은 그 화면 단추가 대신) */
const RECORD_PAGES: ReadonlySet<AssistPage> = new Set<AssistPage>(['today', 'sales', 'clients', 'inbox', 'agents', 'money', 'calendar', 'grants', 'client', 'module'])

export function AiAssist(props: AiAssistProps) {
  // D-257 팀장도 띠가 보인다(Gemini 만) — AI 전략실은 따로(대표만)
  const access = useAiAssistAccess()
  if (access === 'no') return null
  return <AiAssistInner {...props} />
}

function AiAssistInner({ page, scope, title, presets, build, variant = 'bar', quick = 3, label = 'AI 도우미', className = '', onSaveItem, itemActions, resultActions, record, onRecorded, defaultClientId, pin, inline = false, dock }: AiAssistProps) {
  // D-823 구독 고객에게는 모듈 판정이 있어야 뜻이 있는 단추를 내지 않는다
  const customerAud = useCustomerAudience()
  const list = useMemo(() => presetsShown(presets, customerAud), [presets, customerAud])
  const key = scope ?? page
  const [open, setOpen] = useState(false)
  // D-628 오른쪽 판에 알리는 번호 · 판 안에서 단추로 다시 열 때마다 올리는 수(같은 판이 살아 있어도 고른 질문을 다시 받게)
  const dockKey = useRef(0)
  if (!dockKey.current) dockKey.current = nextPageChatKey()
  const [runTick, setRunTick] = useState(0)
  const autoPref = useChatAutoOpen()
  // D-629 다른 AI 단추가 이미 받아 둔 서버 모델 목록이 있으면 그것부터(판을 열자마자 '자동' 이 어느 모델인지 보이게)
  const [status, setStatus] = useState<AssistStatus | null>(() => peekAssistStatus())
  const [choice, setChoice] = useState<AiChoice | null>(() => readChoice())
  // D-244 한 화면에 도우미가 여럿이면(머리줄 단추 · 탭 띠) 한 곳에서 모델을 바꿔도 모두 따라오게 — 다른 탭에서 바꾼 것도
  useEffect(() => {
    // 알림에 담긴 선택을 그대로(저장 공간이 막혀도 같은 화면은 맞춘다) · 다른 탭은 저장된 것을 다시 읽는다
    const fromEvent = (e: Event) => setChoice(((e as CustomEvent<AiChoice | null>).detail ?? null) as AiChoice | null)
    const fromStorage = () => setChoice(readChoice())
    window.addEventListener(CHOICE_EVENT, fromEvent)
    window.addEventListener('storage', fromStorage)
    return () => {
      window.removeEventListener(CHOICE_EVENT, fromEvent)
      window.removeEventListener('storage', fromStorage)
    }
  }, [])
  const [pendingRun, setPendingRun] = useState<string | null>(null)
  // 할 일을 넣었으면 판을 닫을 때 화면 목록을 다시 읽는다 — 열린 채 다시 읽으면 방금 답에 '자료가 바뀌었어요' 가 떠서
  const recorded = useRef(false)

  const loadStatus = useCallback(async (withModels = false, probe = false) => {
    try {
      const s = await fetchAssistStatus(withModels, probe)
      setStatus(s)
      return s
    } catch {
      return null
    }
  }, [])

  const effective: AiChoice = choice ?? status?.defaultChoice ?? FALLBACK_DEFAULT

  const openWith = (id: string | null) => {
    setPendingRun(id)
    setRunTick((t) => t + 1)
    // D-628 PC — 화면을 덮지 않고 오른쪽 판에(화면 머리의 도우미만 · 창 · 카드 안은 예전 판)
    if (!inline && openAssistInDock(dockKey.current)) return
    setOpen(true)
  }
  const panelProps = {
    page,
    scope: key,
    title,
    presets: list,
    build,
    status,
    loadStatus,
    choice,
    effective,
    setChoice: (c: AiChoice | null) => {
      setChoice(c)
      saveChoice(c)
    },
    autoRun: pendingRun,
    autoTick: runTick,
    onSaveItem,
    itemActions,
    resultActions,
    record: record ?? RECORD_PAGES.has(page),
    defaultClientId,
    pin,
    onRecorded: () => {
      recorded.current = true
    },
  }
  const afterClose = () => {
    setPendingRun(null)
    if (recorded.current) {
      recorded.current = false
      onRecorded?.()
    }
  }

  // D-627 화면 글자 수 한도 — 띠 · 단추는 경로 줄 오른쪽 [⋯] 이 화면 도구 안으로(질문 칩 · 직접 묻기도 메뉴 줄로). inline 이면 예전처럼 그 자리에
  const entry = (
    <AssistEntry
      inline={inline}
      // D-627 [⋯] 안 — 띠였던 것은 예전 이름 그대로(ai-assist-bar), 머리 단추였던 것은 ai-assist-menu
      testId={variant === 'bar' ? 'ai-assist-bar' : 'ai-assist-menu'}
      title={title}
      label={label}
      list={list.slice(0, quick)}
      ask={!!askPresetOf(page)}
      onOpen={openWith}
      askId={ASK_FIRST}
      original={
        <>
      {variant === 'bar' ? (
        <section
          aria-label="AI 도우미"
          data-testid="ai-assist-bar"
          data-ai-assist="bar"
          // D-478 휴대폰은 띠가 세 줄(약 160px)로 쌓였다 — 한 줄 가로 넘김(PC 는 그대로 줄바꿈)
          className={`flex min-w-0 flex-wrap items-center gap-2 rounded-(--radius-panel) border border-violet-200 bg-gradient-to-r from-violet-50 via-white to-fuchsia-50 px-3 py-2.5 max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:[scrollbar-width:none] ${className}`}
        >
          <OpenButton label={label} onClick={() => openWith(null)} />
          {list.slice(0, quick).map((p, i) => (
            <button
              key={p.id}
              type="button"
              data-testid="ai-assist-chip"
              data-assist={p.id}
              onClick={() => openWith(p.id)}
              className={`tap t-sub min-h-10 max-w-full min-w-0 items-center rounded-full border border-violet-300 bg-white px-3 py-1.5 text-left font-semibold break-keep text-violet-900 hover:bg-violet-100 max-sm:max-w-none max-sm:shrink-0 max-sm:whitespace-nowrap ${i === 0 ? 'inline-flex' : 'hidden sm:inline-flex'}`}
            >
              {p.label}
            </button>
          ))}
          {/* D-288 단추에 없는 것 — 판을 열고 질문 칸에 바로 */}
          {askPresetOf(page) && (
            <button
              type="button"
              data-testid="ai-assist-ask-chip"
              onClick={() => openWith(ASK_FIRST)}
              className="tap t-sub inline-flex min-h-10 max-w-full min-w-0 items-center gap-1 rounded-full border border-dashed border-violet-400 bg-white px-3 py-1.5 font-semibold break-keep text-violet-800 hover:bg-violet-100 max-sm:max-w-none max-sm:shrink-0 max-sm:whitespace-nowrap"
            >
              직접 묻기
            </button>
          )}
          {/* D-255 대표 "곳곳에 제미나이 3.1 플래시 라이트만 — 어디서든 내가 원하는 모델로": 이름만 보이던 칩 → 누르면 고르는 단추 */}
          {/* D-375 휴대폰은 띠가 세 줄이 되어 목록이 밀렸다 — 모델 고르기는 판 안(모델 줄)에서. PC 는 그대로 띠에 */}
          <ModelPicker popover className="ml-auto max-sm:hidden" testId="ai-assist-model-chip" />
        </section>
      ) : (
        <OpenButton label={label} onClick={() => openWith(null)} className={className} />
      )}
        </>
      }
    />
  )

  return (
    <>
      {entry}
      {/* D-627 판은 문서 맨 끝에(포털) — 머리 칸 · [⋯] 안에서 열어도 뒤 화면(카드 · 영업 보드)이 판 위로 올라오지 않게 */}
      {open && createPortal(
        <Suspense fallback={<PanelWait />}>
          <AssistPanel
            {...panelProps}
            onClose={() => {
              setOpen(false)
              afterClose()
            }}
          />
        </Suspense>,
        document.body,
      )}
      {/* D-628 PC — 오른쪽 판의 [대화] 자리에(화면 머리의 도우미만). 한 번 보인 뒤에는 닫아도 살아 있다(답을 기다리던 질문이 끊기지 않게) */}
      {!inline && (
        <PageChat entryKey={dockKey.current} scope={`assist:${key}`} kind="assist" auto={dock === 'auto' && autoPref} launcher={dock === 'auto'} openPhone={() => openWith(null)}>
          <AssistDock entryKey={dockKey.current} chatScope={`assist:${key}`} historyScope={key} title={title} panelProps={panelProps} afterClose={afterClose} />
        </PageChat>
      )}
    </>
  )
}

type PanelProps = Omit<Parameters<typeof PanelType>[0], 'onClose' | 'docked' | 'explicit'>

/**
 * D-628 오른쪽 판 안의 도우미 — 처음(지난 답 없음 · 저절로 열림)은 가벼운 시작 카드, [대화 시작] 을 누르거나 [⋯] 에서 눌러 열었으면 질문 판.
 */
function AssistDock({ entryKey, chatScope, historyScope, title, panelProps, afterClose }: { entryKey: number; chatScope: string; historyScope: string; title: string; panelProps: PanelProps; afterClose: () => void }) {
  const pc = usePageChat()
  const explicit = pc.explicit === entryKey
  const [hadHistory] = useState(() => historyOf(historyScope).length > 0)
  const [begun, setBegun] = useState(() => liveScreenAi(panelProps.page).length > 0)
  // D-712 가운데 화면에서 AI 가 돌기 시작하면 시작 카드 대신 대화로 — '쓰는 중' 과 결과가 이 판에 보이게
  useEffect(() => onScreenAi((e) => (e.page === panelProps.page ? setBegun(true) : undefined)), [panelProps.page])
  const started = begun || explicit || hadHistory || pc.started.includes(chatScope)
  if (started && !begun) setBegun(true)
  if (!started) return <ChatStartCard sub="이 화면 자료로 AI가 답해요" hint={`AI 도우미 · ${title}`} onStart={() => startPageChat(chatScope)} />
  return (
    <Suspense fallback={<PanelWait docked />}>
      <AssistPanel
        {...panelProps}
        docked
        explicit={explicit}
        onClose={() => {
          // 눌러서 연 것이면 그 화면 대화창으로 돌아가고(없으면 판을 닫는다), 그 화면의 대화창으로 떠 있던 것이면 판을 닫는다
          if (explicit) closeAssistInDock(entryKey)
          else closePageDock()
          afterClose()
        }}
      />
    </Suspense>
  )
}

/** D-1055 판을 받는 동안 — 휴대폰은 판이 올라올 자리에, PC 는 오른쪽 판 안에 */
function PanelWait({ docked = false }: { docked?: boolean }) {
  const line = (
    <p role="status" className="t-sub flex items-center gap-2 text-slate-600" data-testid="ai-assist-wait">
      <Loader2 aria-hidden="true" className="size-4 animate-spin" />
      AI 도우미를 여는 중…
    </p>
  )
  if (docked) return <div className="flex flex-1 items-center justify-center p-6">{line}</div>
  return <div className="fixed inset-x-0 bottom-0 z-50 flex min-h-40 items-center justify-center rounded-t-2xl border border-slate-200 bg-white p-6 shadow-xl">{line}</div>
}

/** D-627 [⋯] 메뉴 안이면 메뉴 줄(AI 도우미 · 질문 · 직접 묻기), 아니면 예전 띠 · 단추 */
function AssistEntry({ inline, title, label, list, ask, onOpen, askId, original, testId }: { inline: boolean; title: string; label: string; list: AssistPreset[]; ask: boolean; onOpen: (id: string | null) => void; askId: string; original: ReactNode; testId: string }) {
  return (
    <InPageTools inline={inline}>
      <AssistMenuOrOriginal title={title} label={label} list={list} ask={ask} onOpen={onOpen} askId={askId} original={original} testId={testId} />
    </InPageTools>
  )
}

function AssistMenuOrOriginal({ title, label, list, ask, onOpen, askId, original, testId }: { title: string; label: string; list: AssistPreset[]; ask: boolean; onOpen: (id: string | null) => void; askId: string; original: ReactNode; testId: string }) {
  const inMenu = useInPageTools()
  // [⋯] 를 펼쳤으면 곧 누를 수 있다 — 판을 미리 받아 둔다(못 받아도 누를 때 다시)
  useEffect(() => {
    if (inMenu) loadPanel().catch(() => undefined)
  }, [inMenu])
  if (!inMenu) return <>{original}</>
  return (
    <div className="flex flex-col gap-0.5" data-ai-assist="menu" data-testid={testId}>
      <button type="button" data-testid="ai-assist-open" data-ai-assist="open" data-guide="fn-ai-assist" onClick={() => onOpen(null)} className={`${MENU_ROW} text-violet-800 hover:bg-violet-50`}>
        <Sparkles aria-hidden="true" className="size-4 shrink-0 text-violet-600" />
        <span className="min-w-0 flex-1">
          {label}
          {title ? <span className="t-meta block truncate font-normal text-slate-500">{title}</span> : null}
        </span>
      </button>
      {list.map((p) => (
        <button key={p.id} type="button" data-testid="ai-assist-chip" data-assist={p.id} onClick={() => onOpen(p.id)} className={`${MENU_ROW} pl-9 font-normal text-slate-700`}>
          {p.label}
        </button>
      ))}
      {ask && (
        <button type="button" data-testid="ai-assist-ask-chip" onClick={() => onOpen(askId)} className={`${MENU_ROW} pl-9 font-normal text-violet-800`}>
          직접 묻기
        </button>
      )}
      {/* D-255 어디서든 모델 고르기 — 메뉴 안에서 고르는 동안 메뉴는 열려 있다(data-menu-keep) */}
      <div data-menu-keep className="px-3 py-1 max-sm:hidden">
        <ModelPicker popover testId="ai-assist-model-chip" />
      </div>
    </div>
  )
}

function OpenButton({ label, onClick, className = '' }: { label: string; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      data-testid="ai-assist-open"
      data-ai-assist="open"
      data-guide="fn-ai-assist"
      onClick={onClick}
      className={`tap t-body inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-(--radius-control) border border-violet-500 bg-gradient-to-r from-violet-600 to-fuchsia-600 px-3.5 py-1.5 font-semibold whitespace-nowrap text-white shadow-sm hover:from-violet-700 hover:to-fuchsia-700 sm:min-h-10 ${className}`}
    >
      <Sparkles aria-hidden="true" className="size-4 shrink-0" />
      {label}
    </button>
  )
}
