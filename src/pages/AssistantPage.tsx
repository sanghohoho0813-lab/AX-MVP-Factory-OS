/**
 * D-711 AI 비서 — 대표(2026-12-02) "클로드급으로 다 바꿔 보자 · 어느 대화에서 하든 다 기억하고 연결되게 · 궁금하면 내 운영 체계를 먼저 찾게".
 *
 *  가운데  대화(Claude 처럼 — 내 말 오른쪽 · AI 답 왼쪽 · 맨 아래 질문칸 · Enter 보내기)
 *  오른쪽  누른 문서(복사 · 내려받기 · 고치기) · 기억 창고(모든 대화가 같이 쓰는 기억)
 *  왼쪽    대화 목록(오늘 · 어제 · 지난 7일 · 이전) — 접히는 판
 *
 * 'Claude 보다 나은 점' — 묻지 않아도 내 기억 · 물어본 업체의 OS 판정 · 일정 · 서류 · 내 할 일을 같이 보고 답한다.
 * 답에서 나온 기억은 기억 창고로(모든 대화 · 모든 기기) · 할 일은 일정으로 · 업체 이야기는 그 업체에 묶인다.
 * 저장: 기존 모듈 기록(새 표 · 운영 SQL 0). AI: 서버 단추 assistant.chat(문지기 · 팀장/고객 모델 제한 · 내부 자료 잠금 그대로).
 */
import { Suspense, lazy, useCallback, useContext, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { isKakaoTalk, pastedTalk } from '../services/kakaoShape'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Brain, Building2, Check, ChevronRight, Download, History, ListIcon, ListTodo, Loader2, MessageSquarePlus, MessageSquareText, Mic, Paperclip, SendHorizontal, Square, X, Flag } from 'lucide-react'
import { compoundParts } from '../services/command/compound'
import { confirmSay } from '../services/command/confirmSay'
import { planCommand, type CommandPlan, type PlanContext } from '../services/command/router'
import { cardOnly, loadGrantNotices, loadUploadWaiting, runCommand, runnable } from '../services/command/runner'
import { commandSection, onePrimary, type CommandResult } from '../services/command/types'
import { startJob } from '../services/jobs/jobBus'
import { useLazyScreenSearch, type ScreenSearchFn } from '../components/guide/useLazyScreenSearch'
import { commandSubject, openCommandTarget } from '../services/homeAsk/homeOpen'
import { followUp, rememberSaid, type LastSay } from '../services/command/followUp'
import { guideSubject } from '../services/command/guideCommand'
import { useDictation, type DictationEnd } from '../lib/useDictation'
import { joinSpoken } from '../lib/dictation'
import { DictationBar } from '../components/chat/DictationBar'
import { TodoCommandCard } from '../components/home/TodoCommandCard'
import { useTodoCommand } from '../components/home/useTodoCommand'
import { TodoEditCard } from '../components/home/TodoEditCard'
import { useTodoEdit } from '../components/home/useTodoEdit'
import { isQuickPlan, useQuickAct } from '../components/home/useQuickAct'
import { useClientAct } from '../components/home/useClientAct'
import { useClientSaveNews } from '../services/clientSaveNews'
import { CommandResultCard } from '../components/command/CommandResultCard'
import { answerSpeech, primeSpeech, speakResult } from '../lib/speakPref'
import { homeAliases } from '../services/homeAsk/homeAskStore'
import { AuthContext } from '../auth/authContext'
import { useAiAssistAccess } from '../auth/ownerAiAccess'
import { useViewingPilot } from '../auth/osAccess'
import { useBankLine, useSenderLine } from '../components/layout/useCurrentUser'
import { useToast } from '../components/ui/toastContext'
import { copyText } from '../lib/copyText'
import { errorText } from '../lib/errorText'
import { downloadText } from '../components/consulting/studioParts'
import { generateId } from '../storage/localStore'
import { todayLocalDate } from '../lib/appClock'
import { repeatLabel, todoDayLabel } from '../services/homeAsk/todoCommand'
import { goalsOf } from '../services/goalProgress'
import { fixTodoNames, nearClientFix } from '../services/command/nameFix'
import { useKakao } from '../components/ops/useKakao'
import { answerPaste } from '../services/command/pasteCommand'
import { todoEditDoneText } from '../services/homeAsk/todoEdit'
import { TODO_KIND_LABEL } from '../services/journalKind'
import { CHAT_TINT } from '../lib/pageChat'
import { canUploadFiles, listClients } from '../services/clientOpsService'
import { outboundNotices } from '../services/outbound'
import { createJournalEntry, listJournal } from '../services/journalService'
import { AssistError } from '../services/aiAssist/client'
import { dueFromWhen, todoText } from '../services/aiAssist/actions'
import { BotBubble, BotRow } from '../components/chat/bubbles'
import { AssistantMessage, UserMessage, type AnswerActions } from '../components/assistant/AnswerBlock'
import { MiniMarkdown } from '../components/assistant/MiniMarkdown'
import { ActivityPanel, DocPanel, MemoryPanel, activityMeta } from '../components/assistant/SidePanel'
import { loadActivities, type ActivityEntry } from '../services/assistant/activity'
import { ACTIVITY_EVENT } from '../services/aiAssist/screenBus'
import { ConversationList } from '../components/assistant/ConversationList'
import { ModelPicker } from '../components/ai/ModelPicker'
import type { ClientOpsRecord } from '../types/clientOps'
import type { JournalEntry } from '../types/bridge'
import { MAX_ATTACH, UNREAD_ATTACH_TEXT, SEED_KEY, conversationFromSeed, seedOf, type ChatSeed, conversationMarkdown, docFileName, explicitMemory, freshMemories, replaceMessage, splitAnswer, titleFrom, withMessage, type ChatAttachment, type ChatMessage, type Conversation, type Memory } from '../services/assistant/model'
import { loadConversations, loadMemories, removeConversation, removeMemory, saveConversation, saveMemory } from '../services/assistant/store'
import type { TurnSent } from '../services/assistant/turn'
import { HAND_PARAM, dropHand, heldHand } from '../services/assistant/handTo'
import { overviewLabel } from '../services/assistant/overview'
import { josa } from '../lib/josa'
import { featureUsable, useEntitlements } from '../lib/entitlementsStore'
import { briefChips, suggestFor, type BriefChip } from '../services/assistant/brief'
import { AUDIO_FILE_MAX_BYTES, AUDIO_FILE_MAX_SEC, audioCostOf, audioDurationOf } from '../services/assistant/audioFile'
import { keepableUnread, ATTACH_ACCEPT, ATTACH_MAX_BYTES, ATTACH_PDF_PAGES, AUDIO_HINT, attachFailText, attachReadOf, cleanAttachText } from '../services/assistant/attach'
import { attachFileOf, keepAttachFile } from '../services/assistant/attachFiles'
import { claimsAction, fileAsk, receiptSaid, vaultTarget } from '../services/assistant/vault'
import { doSaysOf, splitSteps, stepsLeft } from '../services/assistant/doSay'
import { handNewClientDocs, type HandoffDoc } from '../services/docHandoff'
import { CARD_PATH, RECEIPT_PATH, handCards, handReceipts } from '../services/cardHand'
import { cardSaid } from '../services/docPut'
import { docCompanyFrom } from '../services/docTarget'
import type { DocBatchSummary } from '../services/docAutoAnalyze'


type Panel = { kind: 'doc'; msgId: string; index: number } | { kind: 'memory'; q?: string } | { kind: 'activity' } | { kind: 'activityDoc'; id: string } | null
interface Busy {
  convId: string
  startedAt: number
  sent: TurnSent | null
  /** D-740 흐르는 답(지금까지 쓴 본문) — 끝난 답이 오면 그것으로 바뀐다 */
  preview?: string
  abort: AbortController
}

const nowIso = () => new Date().toISOString()
/** D-883 대화 목록을 펼쳐 둘지(이 브라우저 · PC 에서만 기억) */
const LIST_OPEN_KEY = 'axmvp.assistant.listOpen'
/** D-889 파일이 없어 못 한 '서류함에 넣기' 를 기억하는 시간 — 그 안에 파일을 붙이면 이어서 한다 */
const PENDING_VAULT_MS = 15 * 60_000
/** 파일을 다시 붙이며 하는 짧은 말 — '여기 · 다시 붙였어 · 첨부했어' */
const REATTACHED = /^(?:자\s*)?(?:여기|이거|이것|이\s*파일|다시)?(?:요|야)?[\s,]*(?:다시\s*)?(?:(?:붙였|첨부했|올렸|넣었|보냈)(?:어|어요|음|습니다|다)?)?[.!~\s]*$/

interface VaultJob {
  convId: string
  clientId: string
  docs: HandoffDoc[]
}
// D-883 붙인 파일을 서류함에 — 업체 화면과 같은 '서류 올리기' 창을 이 화면 위에 연다(저장 · 칸 분류 · 회사 정보 채우기는 그 창이)
const BulkDocUploadSheet = lazy(() => import('../components/ops/BulkDocUploadSheet').then((m) => ({ default: m.BulkDocUploadSheet })))
const newConv = (owner: string, clientId = ''): Conversation => ({ id: `aic_${generateId()}`, title: '새 대화', clientId, owner, createdAt: nowIso(), updatedAt: nowIso(), messages: [] })

function sentLine(s: TurnSent): string {
  const parts = [
    s.memories ? `기억 ${s.memories}개` : '',
    s.clients.length ? s.clients.map((c) => c.name).join(' · ') : '',
    s.priorTurns ? `앞선 대화 ${s.priorTurns}개` : '',
    s.todos ? `할 일 ${s.todos}개` : '',
    s.attachments ? `첨부 ${s.attachments}개` : '',
    s.activities ? `화면에서 한 일 ${s.activities}개` : '',
    s.notices ? `보낼 안내 ${s.notices}건` : '',
    s.week ? `그 주 기록 ${s.week}건` : '',
    // D-748 물음이 OS 전체를 가리켜 같이 본 것
    s.overview ? overviewLabel(s.overview) : '',
  ].filter(Boolean)
  // D-748 조사는 마지막 낱말 받침대로('이번 달 돈을' · '그 주 기록 3건을' · '할 일 3개를')
  return parts.length ? `${josa(parts.join(' · '), '을/를')} 같이 보고 답했어요` : ''
}

export function AssistantPage() {
  const auth = useContext(AuthContext)
  const access = useAiAssistAccess()
  // 대표가 팀장 화면으로 볼 때는 쓰지 않는다 — 대화 · 기억이 팀장 작업공간에 섞이지 않게(그 보기는 읽기만)
  const viewing = useViewingPilot() !== null
  const { showToast } = useToast()
  const { ent } = useEntitlements()
  const ws = auth?.currentWorkspaceId ?? null
  const owner = auth?.session?.user.id ?? 'local'
  const today = todayLocalDate()

  const [convs, setConvs] = useState<Conversation[]>([])
  const [activeId, setActiveId] = useState('')
  const [draftConv, setDraftConv] = useState<Conversation>(() => newConv(owner))
  const [memories, setMemories] = useState<Memory[]>([])
  // D-712 가운데 화면에서 AI 로 한 일(이번 달 + 지난달 · 모든 기기)
  const [activities, setActivities] = useState<ActivityEntry[]>([])
  const [clients, setClients] = useState<ClientOpsRecord[]>([])
  // D-771 말로 수금 확인 뒤 — 저장된 업체 판을 이 화면 목록에도(다음 물음 · 되돌리기가 최신 판을 보게)
  useClientSaveNews(setClients)
  const [journal, setJournal] = useState<JournalEntry[]>([])
  /** 업무 일기를 읽었나 — 못 읽었으면 '다시 연락' 을 세지 않는다 */
  const [journalRead, setJournalRead] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [text, setText] = useState('')
  // D-761 화면 이름 찾기(오늘 대화창과 같은 표) — 글을 적기 시작하면 받는다
  const screens = useLazyScreenSearch(text.trim().length > 0)
  const [files, setFiles] = useState<ChatAttachment[]>([])
  // D-715 PDF · 한글 · 사진을 글로 읽는 동안(무엇을 · 얼마나)
  const [reading, setReading] = useState<{ name: string; label: string; ratio: number } | null>(null)
  const [dropping, setDropping] = useState(false)
  // D-717 녹음 파일(대표만) — 넣으면 길이 · AI 부를 수를 먼저 보이고 [받아 적기] 를 눌러야 시작 · 받아 적는 동안 몇 번째 조각인지
  const [pendingAudio, setPendingAudio] = useState<{ file: File; sec: number | null } | null>(null)
  const [hearing, setHearing] = useState<{ name: string; done: number; total: number } | null>(null)
  const hearAbort = useRef<AbortController | null>(null)
  const [panel, setPanel] = useState<Panel>(null)
  // D-883 대화 목록 — PC 에서는 처음부터 펼쳐 둔다(대표: "얘기한 내역이 LLM 처럼 쌓여 보이게" · 닫으면 이 브라우저가 기억한다 · 휴대폰은 예전처럼 단추로)
  // D-883 서류함에 넣는 중인 묶음 — 어느 대화에서 · 어느 업체로 · 무슨 파일을(원본)
  const [vault, setVault] = useState<VaultJob | null>(null)
  const vaultRef = useRef<VaultJob | null>(null)
  vaultRef.current = vault
  const vaultSaved = useRef(false)
  // D-883 이 화면 칸의 폭 — 목록 + 대화 + 오른쪽 판(문서 · 기억)이 함께 들어갈 만큼 넓을 때만 셋을 나란히
  const rootRef = useRef<HTMLDivElement>(null)
  const [boxW, setBoxW] = useState(0)
  useEffect(() => {
    const el = rootRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setBoxW(el.clientWidth))
    ro.observe(el)
    setBoxW(el.clientWidth)
    return () => ro.disconnect()
  }, [])
  const [listOpen, setListOpenRaw] = useState(() => {
    try {
      const saved = localStorage.getItem(LIST_OPEN_KEY)
      if (saved === '0') return false
      if (saved === '1') return true
      return typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches
    } catch {
      return false
    }
  })
  const setListOpen = useCallback((v: boolean | ((cur: boolean) => boolean)) => {
    setListOpenRaw((cur) => {
      const next = typeof v === 'function' ? v(cur) : v
      // 휴대폰에서 대화를 고르며 닫히는 것은 기억하지 않는다(PC 에서 닫은 것만)
      try {
        if (window.matchMedia('(min-width: 1024px)').matches) localStorage.setItem(LIST_OPEN_KEY, next ? '1' : '0')
      } catch {
        /* 저장 못 해도 화면은 그대로 */
      }
      return next
    })
  }, [])
  // 목록은 펼쳐 둔 채여도, 오른쪽 판이 열려 있고 칸이 좁으면(PC) 그동안만 비킨다(가운데 대화가 좁아지지 않게 · 저장한 여닫음은 그대로).
  //   휴대폰(1024px 미만)은 목록이 화면을 덮는 판이라 그대로.
  const LIST_WITH_PANEL_MIN = 1240
  const pcBox = typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches
  const listShown = listOpen && !(panel && pcBox && boxW > 0 && boxW < LIST_WITH_PANEL_MIN)
  const toggleList = () => {
    // 오른쪽 판에 가려 비켜 있던 목록을 부르면 — 판을 닫고 목록을 보인다
    if (listOpen && !listShown) setPanel(null)
    else setListOpen((v) => !v)
  }
  const [pickOpen, setPickOpen] = useState(false)
  const [pickQ, setPickQ] = useState('')
  // D-762 대화마다 따로 — 한 대화가 답을 쓰는 동안 다른 대화를 열어 또 시킬 수 있다(작업판에 둘 다 보인다)
  const [busyMap, setBusyMap] = useState<Record<string, Busy>>({})
  const [, setTick] = useState(0)
  const scrollRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const convsRef = useRef<Conversation[]>([])
  const memRef = useRef<Memory[]>([])
  const activeIdRef = useRef('')
  /** D-864 이어 묻기 · 고쳐 말하기 — 대화마다 방금 한 말(오늘 대화창과 같은 규칙 · 10분 안 · 새로 고치면 잊는다) */
  const lastSay = useRef<Record<string, LastSay>>({})
  convsRef.current = convs
  memRef.current = memories
  activeIdRef.current = activeId
  // D-762 끝난 순간 그 대화를 보고 있으면 작업판에 '끝남' 줄을 남기지 않는다
  const mountedRef = useRef(true)
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const active = useMemo(() => convs.find((c) => c.id === activeId) ?? draftConv, [convs, activeId, draftConv])
  /** 지금 보는 대화가 쓰는 중인 답(다른 대화가 쓰는 중이어도 이 대화는 막지 않는다) */
  const busy: Busy | null = busyMap[active.id] ?? null
  const anyBusy = Object.keys(busyMap).length > 0
  const navigate = useNavigate()
  const setBusyOf = useCallback((id: string, f: (b: Busy | undefined) => Busy | undefined) => setBusyMap((m) => {
    const next = f(m[id])
    if (next === m[id]) return m
    const copy = { ...m }
    if (next) copy[id] = next
    else delete copy[id]
    return copy
  }), [])
  const clientName = useCallback((id: string) => (id ? clients.find((c) => c.id === id)?.companyName ?? '' : ''), [clients])
  /** D-1069 업체 목록을 읽었는지 — 못 읽은 채로 '맞는 업체가 없어요' 라고 답하지 않게, 보낼 때 한 번 더 읽는다 */
  const clientsRead = useRef(false)
  const rereading = useRef(false)
  const clientsNow = useRef<ClientOpsRecord[]>([])
  clientsNow.current = clients

  // 처음 — 대화 · 기억 · 업체 · 할 일을 함께 읽는다(못 읽은 것이 있어도 화면은 연다)
  useEffect(() => {
    let alive = true
    setLoaded(false)
    void Promise.allSettled([loadConversations(ws, owner), loadMemories(ws, owner), listClients(ws), listJournal(ws)]).then(([c, m, cl, j]) => {
      if (!alive) return
      if (c.status === 'fulfilled') setConvs(c.value)
      if (m.status === 'fulfilled') setMemories(m.value)
      clientsRead.current = cl.status === 'fulfilled'
      if (cl.status === 'fulfilled') setClients(cl.value)
      if (j.status === 'fulfilled') setJournal(j.value)
      setJournalRead(j.status === 'fulfilled')
      setLoadError(c.status === 'rejected' || m.status === 'rejected' ? '지난 대화 · 기억을 못 읽었어요 — 새로 고쳐 주세요.' : '')
      setLoaded(true)
    })
    return () => {
      alive = false
    }
  }, [ws, owner])

  // D-712 화면에서 한 일 — 처음 · 다른 화면에서 새로 기록될 때마다 다시 읽는다
  useEffect(() => {
    let alive = true
    const load = () =>
      void loadActivities(ws, owner)
        .then((list) => alive && setActivities(list))
        .catch(() => undefined)
    load()
    window.addEventListener(ACTIVITY_EVENT, load)
    return () => {
      alive = false
      window.removeEventListener(ACTIVITY_EVENT, load)
    }
  }, [ws, owner])

  // D-713 주소로 바로 — ?c=<대화> · ?act=<화면에서 한 일> · ?client=<업체>(그 업체에 묶은 새 대화) — 업체 화면 'AI 로 한 일' 에서 온다. 한 번 쓰고 주소에서 지운다
  const [params, setParams] = useSearchParams()
  const wantC = params.get('c')
  const wantAct = params.get('act')
  const wantClient = params.get('client')
  const wantMem = params.get('mem')
  // D-718 찾기(Ctrl K)에서 'AI 비서에게 묻기' — ?ask=<물음> 이면 새 대화로 바로 묻는다(한 번만)
  const wantAsk = params.get('ask')
  const askedRef = useRef('')
  useEffect(() => {
    if (wantMem === null) return
    setPanel({ kind: 'memory', q: wantMem })
    setParams(
      (p) => {
        p.delete('mem')
        return p
      },
      { replace: true },
    )
  }, [wantMem, setParams])
  useEffect(() => {
    if (!loaded || (!wantC && !wantClient)) return
    if (wantC && convsRef.current.some((c) => c.id === wantC)) setActiveId(wantC)
    else if (wantClient) {
      setActiveId('')
      setDraftConv(newConv(owner, wantClient))
    }
    setParams(
      (p) => {
        p.delete('c')
        p.delete('client')
        return p
      },
      { replace: true },
    )
  }, [loaded, wantC, wantClient, owner, setParams])
  useEffect(() => {
    if (!loaded || wantAsk === null) return
    const q = wantAsk.trim().slice(0, 2000)
    setParams(
      (p) => {
        p.delete('ask')
        return p
      },
      { replace: true },
    )
    if (!q || askedRef.current === q) return
    askedRef.current = q
    setPanel(null)
    // AI 를 못 쓰는 때(권한 · 팀장 화면 보기 · 다른 답을 쓰는 중)는 질문칸에만 넣어 둔다
    if (access === 'no' || access === 'setup' || viewing) {
      setText(q)
      return
    }
    void send(q, [], newConv(owner, ''))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, wantAsk])
  // D-1072 다른 화면에서 맡긴 일([AI로 사업계획서 초안] · [AI로 문장 다듬기]) — 업체 · 글을 들고 와서 새 대화로 바로 시작한다.
  //   꺼내 쓴 뒤 비운다(새로 고쳐도 다시 시작하지 않는다) · 규칙 길잡이는 지나지 않는다(plain)
  const wantHand = params.get(HAND_PARAM)
  const handDone = useRef(false)
  useEffect(() => {
    if (!loaded || wantHand === null || handDone.current) return
    handDone.current = true
    const hand = heldHand()
    dropHand()
    setParams(
      (p) => {
        p.delete(HAND_PARAM)
        return p
      },
      { replace: true },
    )
    if (!hand) return
    setPanel(null)
    const attach: ChatAttachment[] = hand.file ? [{ name: hand.file.name, chars: hand.file.text.length, text: hand.file.text }] : []
    const conv = newConv(owner, hand.clientId)
    if (access === 'no' || access === 'setup' || viewing) {
      setDraftConv(conv)
      setActiveId('')
      setText(hand.ask)
      return
    }
    void send(hand.ask, attach, conv, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, wantHand])
  // D-734 오늘 화면 대화창 [AI 비서에서 이어서] — 그 물음 · 답을 새 대화로(AI 다시 안 부름) · 다음 물음부터 이어서
  const wantSeed = params.get('seed')
  useEffect(() => {
    if (!loaded || wantSeed === null) return
    setParams(
      (p) => {
        p.delete('seed')
        return p
      },
      { replace: true },
    )
    let seed: ChatSeed | null = null
    try {
      seed = seedOf(JSON.parse(sessionStorage.getItem(SEED_KEY) ?? 'null'))
      sessionStorage.removeItem(SEED_KEY)
    } catch {
      seed = null
    }
    if (!seed) return
    const cid = seed.clientId && clients.some((c) => c.id === seed.clientId) ? seed.clientId : ''
    const conv = conversationFromSeed(seed, { id: `aic_${generateId()}`, owner, clientId: cid, now: nowIso(), idOf: generateId })
    setPanel(null)
    putConv(conv)
    setActiveId(conv.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, wantSeed])
  useEffect(() => {
    if (!wantAct || !activities.length) return
    if (activities.some((a) => a.id === wantAct)) setPanel({ kind: 'activityDoc', id: wantAct })
    setParams(
      (p) => {
        p.delete('act')
        return p
      },
      { replace: true },
    )
  }, [wantAct, activities, setParams])

  // 쓰는 중 — 1초마다 걸린 시간
  useEffect(() => {
    if (!anyBusy) return
    const t = window.setInterval(() => setTick((n) => n + 1), 1000)
    return () => window.clearInterval(t)
  }, [anyBusy])

  // 새 말 · 쓰는 중이면 맨 아래로
  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [active.messages.length, busy?.sent, activeId])
  // D-740 답이 흐르는 동안 — 맨 아래를 보고 있을 때만 따라 내려간다(위로 올려 읽는 중이면 그대로)
  const previewLen = busy?.preview?.length ?? 0
  useEffect(() => {
    const el = scrollRef.current
    if (!el || !previewLen) return
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 160) el.scrollTop = el.scrollHeight
  }, [previewLen])

  const putConv = useCallback(
    (c: Conversation, persist = true) => {
      // 다음 줄이 바로 이 대화에 이어 적어도 방금 것이 빠지지 않게(화면이 다시 그려지기 전에도 최신)
      convsRef.current = [c, ...convsRef.current.filter((x) => x.id !== c.id)]
      setConvs((list) => [c, ...list.filter((x) => x.id !== c.id)].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)))
      if (persist) void saveConversation(ws, c).catch(() => showToast('대화를 저장하지 못했어요 — 이 화면에는 남아 있어요. 잠시 뒤 다시 말하면 함께 저장돼요.'))
    },
    [ws, showToast],
  )

  const startNew = (closeList = true) => {
    setActiveId('')
    setDraftConv(newConv(owner, ''))
    setPanel(null)
    // D-883 PC 에서는 목록을 펼친 채 둔다(쌓인 대화가 늘 보이게) — 휴대폰에서만 목록을 닫고 대화로
    if (closeList && window.matchMedia('(max-width: 1023px)').matches) setListOpen(false)
    setText('')
    setFiles([])
    window.setTimeout(() => inputRef.current?.focus(), 0)
  }

  const currentConv = (id: string): Conversation | undefined => convsRef.current.find((c) => c.id === id)

  /** D-883 규칙으로 적는 한 장(도우미) — 서류함에 넣기의 시작 · 끝 · 못 함 */
  const vaultCard = (title: string, extra: Partial<CommandResult> = {}): ChatMessage => ({
    id: `m_${generateId()}`,
    role: 'assistant',
    text: title,
    at: nowIso(),
    command: { kind: 'vault', ok: true, title, heard: ['붙인 파일을 서류함에'], rows: [], links: [], aiText: '', ...extra },
  })
  /** 서류 올리기 창이 실제로 저장을 끝냈다 — 이때만 '넣었어요' 를 대화에 적는다(어느 칸에 · 못 올린 것 · 읽어 넣은 정보 수) */
  const vaultDone = (saved: ClientOpsRecord, summary: DocBatchSummary) => {
    setClients((list) => list.map((r) => (r.id === saved.id ? saved : r)))
    const v = vaultRef.current
    if (!v) return
    vaultSaved.current = true
    const c = currentConv(v.convId)
    if (!c) return
    const placed = summary.placed ?? []
    const failed = summary.failed ?? []
    // D-884 이 대화가 아직 어느 업체에도 묶여 있지 않으면 그 업체에 묶는다 — 이어서 '유효기간 언제까지야 · 서류 뭐 남았어' 처럼 이름 없이 물어도 그 업체로
    const bind = !c.clientId
    const notes = [
      bind ? `이 대화를 ${saved.companyName}에 묶었어요 — 이름 없이 물어도 그 업체 자료로 답해요(위 [업체 묶기] 에서 풀 수 있어요)` : '',
      summary.entered.length ? `서류에서 읽어 회사 정보에 넣은 것 ${summary.entered.length}건` : '',
      summary.flagged.length ? `확인할 정보 ${summary.flagged.length}건 — 업체 화면 맞춤 추천에서 확인해 주세요` : '',
      ...summary.warnings,
      canUploadFiles() ? '' : '파일 원본은 클라우드 연결 뒤에 보관돼요 — 지금은 받음 표시와 읽은 정보만 넣었어요.',
    ].filter(Boolean)
    const msg = vaultCard(`${saved.companyName} 서류함에 넣었어요 — 서류 ${summary.files}건${failed.length ? ` · 못 올린 ${failed.length}건` : ''}`, {
      heard: ['서류함 저장을 확인했어요'],
      rows: [
        ...placed.map((x) => ({ label: x.fileName, value: `'${x.label}' 칸${x.same ? ' · 이미 있던 파일' : ''}`, strong: true })),
        ...failed.map((x) => ({ label: x.fileName, value: `못 올림 — ${x.reason}` })),
      ],
      ...(notes.length ? { notes } : {}),
      // D-895 넣은 칸으로 바로(서류함 처음 다섯 칸 밖이어도 그 칸이 펼쳐져 보인다)
      links: [{ label: `${saved.companyName} 서류함 열기`, path: `/ops/clients/${encodeURIComponent(saved.id)}?tab=docs${placed.find((x) => x.key)?.key ? `&doc=${encodeURIComponent(placed.find((x) => x.key)!.key!)}` : ''}` }],
      // 넣은 뒤에 흔히 묻는 말(누르면 질문칸에) — 규칙이 바로 답한다
      says: [`${saved.companyName} 만료되는 서류 뭐 있어`, `${saved.companyName} 서류 뭐 남았어`],
    })
    putConv(withMessage(bind ? { ...c, clientId: saved.id } : c, msg, nowIso()))
  }
  /** 창이 닫혔다 — 저장 없이 닫혔으면 '넣지 않았어요' 를 적는다(안 한 일을 한 것처럼 남기지 않게) */
  const closeVault = () => {
    const v = vaultRef.current
    setVault(null)
    if (!v || vaultSaved.current) return
    // D-890 빈 창을 열어 줬는데 파일을 고르지 않고 닫았다 — 이어서 대화에 파일을 붙이면 그 업체 서류함으로 이어서 넣는다(15분 안)
    if (v.docs.length === 0) pendingVault.current[v.convId] = { said: `${clientName(v.clientId)} 서류함에 넣어 줘`, at: Date.now() }
    const c = currentConv(v.convId)
    if (!c) return
    putConv(
      withMessage(
        c,
        vaultCard('서류함에 넣지 않았어요 — 서류 올리기 창이 저장 없이 닫혔어요', {
          heard: ['서류함 저장을 확인했어요'],
          notes: [v.docs.length ? '다시 하려면 "서류함에 넣어 줘" 라고 말해 주세요 — 붙인 파일은 이 화면에 그대로 있어요.' : '아래 [파일 넣기] 로 서류를 붙이기만 해도 이어서 넣어요 — "서류함에 넣어 줘" 라고 말하면 그 업체 서류 올리기 창이 다시 열려요.'],
          says: ['서류함에 넣어 줘'],
        }),
        nowIso(),
      ),
    )
  }
  const vaultRecord = vault ? clients.find((c) => c.id === vault.clientId) : undefined

  /** 묻기 — 내 말을 대화에 넣고(바로 저장) → 보낼 자료 묶기 → 서버 → 답 · 기억 · 저장 */
  const todo = useTodoCommand(() => void listJournal(ws).then(setJournal).catch(() => undefined))
  // D-764 '○○ 끝났어' · '○○ 내일로 미뤄 줘' — 오늘 대화창과 같은 길(흔한 말인데 맞는 할 일이 없으면 보통 물음으로)
  const sendRef = useRef<(q: string, attach: ChatAttachment[], base: Conversation | undefined, plain: boolean) => Promise<void>>(async () => undefined)
  // D-889 서류함에 넣으라고 했는데 파일이 없어(원본이 없어) 못 한 일 — 대화마다 · 이 탭 메모리에만(잠깐). 이어서 파일을 붙이면 그 일을 한다
  const pendingVault = useRef<Record<string, { said: string; at: number }>>({})
  const todoEdit = useTodoEdit({
    load: () => listJournal(ws),
    clientName,
    onRecorded: () => void listJournal(ws).then(setJournal).catch(() => undefined),
    onMiss: (q) => void sendRef.current(q, [], undefined, true),
    onAppt: (a) => logRuleRef.current({ kind: 'todo-edit', ok: true, title: `${a.name} 약속 결과 창을 열었어요 — 그 창에서 저장하면 적혀요`, heard: ['말로 약속 결과'], rows: [], links: [{ label: '업체 화면 열기', path: a.path.split('?')[0] }], aiText: '' }),
  })
  // D-769 말로 쓰기 — 메모 · 비용/매출 적기 · 방금 거 취소 · 설정 말(오늘 대화창과 같은 길)
  // D-1031 카톡 대화 — 골라 적는 창(오늘 · 업체 화면과 같은 창)
  const kakao = useKakao({
    workspaceId: ws,
    userId: auth?.session?.user.id ?? null,
    clients,
    today,
    onClientSaved: (saved) => setClients((list) => list.map((r) => (r.id === saved.id ? saved : r))),
    onJournal: () => void listJournal(ws).then(setJournal, () => undefined),
  })
  const quick = useQuickAct({ clientName, onRecorded: () => void listJournal(ws).then(setJournal).catch(() => undefined), records: () => clients, rerun: (t) => void sendRef.current(t, [], undefined, false) })
  // D-771 말로 수금 확인 · D-775 영업 단계 · D-776 업체 정보 — 오늘 대화창과 같은 길
  const senderLine = useSenderLine()
  const bankLine = useBankLine()
  const clientAct = useClientAct({
    records: () => clients,
    // D-797 [보냈어요] — 보낼 안내 판과 같은 작업공간 · 같은 사람 · 같은 보내는 사람 줄
    workspaceId: () => ws,
    logOwner: () => (viewing ? '' : owner),
    sender: () => senderLine,
    bank: () => bankLine,
    onGo: (path, toast) => {
      navigate(path)
      showToast(toast)
    },
  })
  /**
   * D-907 규칙으로 한 일도 대화에 쌓는다 — 대표(2026-12-14) "개인 일정 넣어줘 이것도 지난 대화에 쌓여야 되는데 안 쌓이네".
   * 할 일 넣기 · 고치기 · 돈 적기 · 업체 기록 · 설정은 질문칸 위의 한 장에서만 보이고 대화에는 남지 않았다(서류함에 넣기 · 모듈 계산만 남았다).
   * 이제 말한 것과 끝난 한 장(누르는 단추는 빼고 읽기만)을 그 대화에 적는다 — 같은 대화에서 같은 결과는 한 번만.
   */
  const addingTodo = useRef(new Set<string>())
  const ruleLog = useRef<{ convId: string; seen: Set<string> } | null>(null)
  const beginRule = (start: Conversation, question: string) => {
    const now = nowIso()
    const isNew = !convsRef.current.some((c) => c.id === start.id)
    const userMsg: ChatMessage = { id: `m_${generateId()}`, role: 'user', text: question, at: now }
    const conv = withMessage(isNew ? { ...start, title: titleFrom(question, []), createdAt: now } : start, userMsg, now)
    putConv(conv)
    setActiveId(conv.id)
    ruleLog.current = { convId: conv.id, seen: new Set() }
  }
  const logRule = (result: CommandResult | null | undefined) => {
    const r = ruleLog.current
    // D-916 '혹시 ○○ 말씀이세요?' 는 묻는 판이라 대화에 남기지 않는다(누르면 고친 말이 대화에 들어간다)
    if (!r || !result || result.kind === 'name-fix') return
    if (r.seen.has(result.title)) return
    r.seen.add(result.title)
    const c = currentConv(r.convId)
    if (!c) return
    const { actions: _actions, ...readOnly } = result
    void _actions
    putConv(withMessage(c, { id: `m_${generateId()}`, role: 'assistant', text: result.title, at: nowIso(), command: readOnly, note: '규칙으로 한 일' }, nowIso()))
  }
  const logRuleRef = useRef(logRule)
  logRuleRef.current = logRule
  useEffect(() => {
    const st = quick.state
    if (st && !st.busy && st.result) logRuleRef.current(st.result)
  }, [quick.state])
  useEffect(() => {
    const st = clientAct.state
    if (st && !st.busy && st.result) logRuleRef.current(st.result)
  }, [clientAct.state])
  useEffect(() => {
    const st = todoEdit.state
    if (!st || st.busy || st.phase !== 'done' || !st.applied.length) return
    const today = todayLocalDate()
    logRuleRef.current({
      kind: 'todo-edit',
      ok: true,
      title: todoEditDoneText(st.cmd, st.applied.length, today, st.applied[0]?.after.dueDate ?? ''),
      heard: ['말로 할 일 고치기'],
      rows: st.applied.slice(0, 8).map((a) => ({ label: a.after.dueDate ? `${Number(a.after.dueDate.slice(5, 7))}/${Number(a.after.dueDate.slice(8, 10))}` : '할 일', value: a.after.content })),
      links: [],
      aiText: '',
    })
  }, [todoEdit.state])
  useEffect(() => {
    const c = todo.cmd
    const moved = c ? Object.keys(c.moved).length : 0
    if (!c || c.busy || (!c.saved.length && !moved)) return
    const today = todayLocalDate()
    logRuleRef.current({
      kind: 'todo',
      ok: true,
      title: [c.saved.length ? `할 일 ${c.saved.length}개를 넣었어요` : '', moved ? '업체의 다음 약속으로 적었어요' : ''].filter(Boolean).join(' · '),
      heard: ['말로 할 일 넣기'],
      // D-1025 일부만 들어갔으면 들어간 줄만 적는다(못 넣은 줄이 '넣었어요' 로 남았다)
      rows: (c.part ? (c.doneItems ?? []) : c.items).slice(0, 12).map((it) => ({ label: `${todoDayLabel(it, today)}${it.repeat ? `부터 ${repeatLabel(it.repeat)}` : ''} · ${TODO_KIND_LABEL[it.kind]}`, value: it.content, strong: true })),
      links: [{ label: '일정 열기', path: '/ops/calendar' }],
      aiText: '',
    })
  }, [todo.cmd])
  const send = async (raw: string, attach: ChatAttachment[] = files, base?: Conversation, plain = false) => {
    primeSpeech()
    let question = raw.trim()
    const start = base ?? active
    if ((!question && !attach.length) || busyMap[start.id] || access === 'no' || access === 'setup' || viewing) return
    // D-834 말로 끝까지 — 한 번 누르는 판이 하나만 떠 있으면 '응 · 적어 줘' 는 그 단추 · '아니 · 취소' 는 판 닫기(오늘 대화창과 같은 규칙)
    const answer = attach.length || plain ? null : confirmSay(question)
    if (answer) {
      const waiting: { yes: () => void; no: () => void }[] = []
      if (todo.waiting) waiting.push({ yes: () => void todo.save(), no: todo.close })
      if (quick.state && !quick.state.busy && !quick.state.undo && onePrimary(quick.state.result?.actions)) waiting.push({ yes: () => quick.act(), no: quick.close })
      const act = clientAct.state
      if (act && !act.busy && !act.undo && act.result?.actions?.length === 1) {
        const id = act.result.actions[0].id
        waiting.push({ yes: () => clientAct.act(id), no: clientAct.close })
      }
      // D-904 가리키는 말로 이어받은 할 일 고치기 — 그 줄 하나를 보여 주고 기다리는 판
      const edit = todoEdit.state
      if (edit && !edit.busy && edit.phase === 'choose' && edit.cmd.ask && edit.choices.length === 1) {
        const row = edit.choices[0]
        waiting.push({ yes: () => todoEdit.pick(row), no: todoEdit.close })
      }
      if (waiting.length === 1) {
        setText('')
        if (answer === 'yes') waiting[0].yes()
        else waiting[0].no()
        return
      }
    }
    // D-1069 업체 목록을 못 읽은 채면 여기서 한 번 더 — 그래도 못 읽으면 적은 말은 그대로 두고 멈춘다('맞는 업체 0곳' 이라고 답하지 않는다)
    if (!clientsRead.current) {
      if (rereading.current) return
      rereading.current = true
      const again = await listClients(ws).catch(() => null)
      rereading.current = false
      if (!again) {
        showToast('업체 목록을 지금은 읽지 못했어요 — 적은 말은 그대로 있어요. 잠시 뒤 다시 보내 주세요.')
        return
      }
      clientsRead.current = true
      clientsNow.current = again
      setClients(again)
    }
    const clients = clientsNow.current
    // D-883 붙인 파일을 '서류함에 넣어 줘' — AI 는 OS 의 자료를 바꾸지 못한다(전에는 이 말이 AI 로 가서 "옮겼습니다" 라고 지어냈다).
    //   규칙으로 받는다: 어느 업체인지 정해지면 그 업체 '서류 올리기' 로 원본을 넘기고(저장 · 분류 · 회사 정보 채우기는 그 화면이) 대화에는 한 일만 적는다.
    // D-884 파일을 붙인 말은 말끝만으로도('올려줘 · 업로드해줘 · 저장해줘') · '이 서류로 업체 등록해줘' 는 새 업체 등록 창으로
    const lastWith = [...start.messages].reverse().find((m) => m.role === 'user' && !m.old && m.attachments?.length)
    // D-889 대표(2026-12-10 23:45): "넣어줘 · 넣어달라니까 해당 업체 서류에" 가 AI 로 가서 "직접 저장할 수 없습니다" 만 되풀이 · 파일을 다시 붙여 보냈는데 요약만 함.
    //   바로 앞 이야기가 그 파일 · 서류함이었으면 '넣어줘' 한 마디도 받고(recent), 파일이 없어 못 한 뒤 파일만 붙여 보내면 그 일을 이어서 한다(pend)
    const lastMine = [...start.messages].reverse().find((m) => m.role === 'user' && !m.old)
    const lastBot = [...start.messages].reverse().find((m) => m.role === 'assistant' && !m.old)
    const pend0 = pendingVault.current[start.id]
    const pend = pend0 && Date.now() - pend0.at < PENDING_VAULT_MS ? pend0 : null
    const botText = `${lastBot?.text ?? ''} ${(lastBot?.answer?.next ?? []).join(' ')}`
    // 앞 답이 다른 곳에 넣자고 한 것이면('할 일로 넣을까요 · 일정에 추가') '넣어줘' 는 그 이야기다 — 서류함으로 읽지 않는다(예전처럼 대화로)
    const elsewhere = /(할\s*일|일정|기억|메모|캘린더)[^.\n]{0,16}(넣|추가|등록|저장)/.test(botText)
    const recent =
      !!lastWith && (!!pend || (!elsewhere && (lastMine === lastWith || (!!lastMine && fileAsk(lastMine.text, { hasEarlier: true }) !== null) || /(서류\s*함|서류\s*올리기|첨부)/.test(botText))))
    let asked = !plain && question ? fileAsk(question, { hasFile: attach.length > 0, hasEarlier: !!lastWith, recent }) : null
    if (!asked && !plain && pend && attach.length > 0 && (!question || REATTACHED.test(question))) asked = 'vault'
    if (asked) {
      delete pendingVault.current[start.id]
      const now0 = nowIso()
      const isNew0 = !convsRef.current.some((c) => c.id === start.id)
      // 이번 말에 붙인 파일 → 없으면 이 대화에서 가장 최근에 붙인 파일
      const atts = attach.length ? attach : (lastWith?.attachments ?? [])
      const keptFiles = atts.map((a) => attachFileOf(a.fid)).filter((k): k is NonNullable<ReturnType<typeof attachFileOf>> => !!k)
      // 서류의 회사 — 오늘 대화창과 같은 함수(사업자등록번호가 맞으면 번호 · 아니면 이름 · 저장하지 않는다)
      const docCo = await docCompanyFrom(atts.map((a) => ({ fileName: a.name, text: a.unread ? '' : attachFileOf(a.fid)?.text || a.text })), clients).catch(() => null)
      // 앞에서 시킨 말('○○ 서류함에 넣어 줘')을 이어서 하는 것이면 그 말의 업체 이름도 같이 읽는다
      const target = vaultTarget(pend?.said ? `${pend.said} ${question}` : question, start.clientId, atts.map((a) => `${a.name}\n${a.unread ? '' : a.text}`).join('\n'), clients, homeAliases(), docCo?.clientId ?? '')
      const userMsg0: ChatMessage = { id: `m_${generateId()}`, role: 'user', text: question, at: now0, ...(attach.length ? { attachments: attach } : {}) }
      // 대화 이름에 파일 이름을 같이('올려줘' 만으로는 나중에 무슨 대화인지 모른다)
      let conv0 = withMessage(isNew0 ? { ...start, title: titleFrom(atts[0] ? `${question} — ${atts[0].name}` : question, attach), createdAt: now0 } : start, userMsg0, now0)
      const names = atts.map((a) => a.name).join(' · ')
      const say = vaultCard
      // 원본만 넘긴다 — 글자는 서류함의 읽기 부품이 다시 읽는다(스캔 인식 · 여러 서류가 든 PDF 나누기까지 서류함에 직접 올린 것과 똑같게)
      const handed: HandoffDoc[] = keptFiles.map((k) => ({ file: k.file }))
      const how = target.by === 'document' ? ' (서류 속 회사로 찾음)' : target.by === 'conversation' ? ' (이 대화에 묶인 업체)' : ''
      const coRow = docCo?.name && !target.clientId ? [{ label: '서류의 회사', value: docCo.name }] : []
      let go = ''
      let openVault: VaultJob | null = null
      let bot: ChatMessage
      // D-889 어느 업체인지 알면 파일이 없어도(원본이 사라졌어도) 그 업체 서류 올리기 창을 바로 연다 — '다시 붙이고 다시 말해 주세요' 로 돌려보내지 않는다
      const openAnyway = asked === 'vault' && !!target.clientId
      if (!atts.length && !openAnyway) {
        if (asked === 'vault') pendingVault.current[start.id] = { said: question, at: Date.now() }
        bot = say(asked === 'new' ? '등록할 서류가 이 대화에 없어요' : '넣을 파일이 이 대화에 없어요', {
          notes: [asked === 'new' ? '아래 [파일 넣기] 로 사업자등록증 같은 서류를 붙이고 "이 서류로 업체 등록해 줘" 라고 말해 주세요.' : '아래 [파일 넣기] 로 서류를 붙이기만 하면 이어서 넣어요(다시 말하지 않아도 돼요) — 어느 업체인지는 서류에서 찾거나 이름을 같이 말하면 돼요.'],
        })
      } else if (atts.length > 0 && !keptFiles.length && !openAnyway) {
        if (asked === 'vault') pendingVault.current[start.id] = { said: question, at: Date.now() }
        bot = say('파일 원본이 지금 이 화면에 없어요 — 서류를 다시 붙여 주세요', {
          notes: [
            '붙인 파일의 원본은 저장하지 않고 이 화면에만 잠깐 들고 있어요(새로 고치거나 다른 기기에서 열면 글자만 남아요).',
            asked === 'vault' ? '아래 [파일 넣기] 로 서류를 다시 붙이기만 하면 이어서 넣어요(다시 말하지 않아도 돼요).' : '서류를 다시 붙이고 "이 서류로 업체 등록해 줘" 라고 말해 주세요.',
          ],
        })
      } else if (asked === 'new' && receiptSaid(question)) {
        // D-1071 영수증은 서류함이 아니라 비용으로 — 사진과 맞춰 보고 사람이 적는다
        handReceipts(keptFiles.map((k) => k.file))
        go = RECEIPT_PATH
        bot = say('영수증으로 적기 창으로 넘겼어요', { rows: [{ label: '파일', value: names }], notes: ['창에서 사진과 맞춰 보고 [비용으로 적기] 를 눌러 주세요(아직 적지 않았어요).'] })
      } else if (asked === 'new' && cardSaid(question)) {
        // D-1037 명함은 서류가 아니다 — 서류함에 넣지 않고 칸만 채우는 창으로
        handCards(keptFiles.map((k) => k.file))
        go = CARD_PATH
        bot = say('명함으로 등록 창으로 넘겼어요', { rows: [{ label: '파일', value: names }], notes: ['창에서 사진과 맞춰 보고 [등록] 을 눌러 주세요(아직 등록되지 않았어요).'] })
      } else if (asked === 'new' && target.clientId) {
        // 새로 등록해 달라고 했는데 이미 있는 업체 — 두 번 등록하지 않고 알려 준다(넣을지는 한 마디로)
        const cname = clientName(target.clientId) || '업체'
        bot = say(`${josa(cname, '은/는')} 이미 등록된 업체예요`, {
          rows: [{ label: '파일', value: names }, { label: '업체', value: `${cname}${how}`, strong: true }],
          notes: ['새로 등록하지 않았어요 — 이 서류를 그 업체 서류함에 넣으려면 아래 말을 눌러 주세요.'],
          says: [`${cname} 서류함에 넣어 줘`],
        })
      } else if (asked === 'vault' && target.clientId) {
        const cname = clientName(target.clientId) || '업체'
        // 화면을 옮기지 않는다 — 이 자리에서 그 업체 '서류 올리기' 창이 열리고, 저장이 끝난 뒤에만 '넣었어요' 를 대화에 적는다(vaultDone)
        vaultSaved.current = false
        openVault = { convId: conv0.id, clientId: target.clientId, docs: handed }
        bot = handed.length
          ? say(`${cname} 서류 올리기를 열었어요 — 파일 ${handed.length}개`, {
              rows: [{ label: '파일', value: names }, { label: '업체', value: `${cname}${how}`, strong: true }],
              notes: ['창이 서류를 읽어 그 업체 서류함에 저장해요 — 저장이 끝나면 어느 칸에 넣었는지 여기에 적어요.'],
            })
          : // D-889 넘길 원본이 없다(앞서 붙인 파일은 글자만 남았거나 · 이 대화에 파일이 없다) — 그래도 그 업체 창은 연다(창에서 파일을 고르면 저장까지)
            say(`${cname} 서류 올리기를 열었어요 — 창에서 파일을 골라 주세요`, {
              rows: [...(atts.length ? [{ label: '파일', value: names }] : []), { label: '업체', value: `${cname}${how}`, strong: true }],
              notes: [
                atts.length
                  ? '앞서 붙인 파일은 원본이 이 화면에 남아 있지 않아요(새로 고치거나 시간이 지나면 글자만 남아요) — 열린 창에 그 파일을 끌어다 놓거나 [파일 올리기] 로 넣어 주세요.'
                  : '이 대화에 붙인 파일이 없어 빈 창을 열었어요 — 창에 파일을 끌어다 놓거나 [파일 올리기] 로 넣어 주세요.',
                '저장이 끝나면 어느 칸에 넣었는지 여기에 적어요.',
              ],
            })
      } else if (target.by === 'many') {
        bot = say(asked === 'new' ? '어느 업체 서류인지 정하지 못했어요' : '어느 업체 서류함에 넣을지 정하지 못했어요', {
          rows: target.candidates.map((id) => ({ label: '후보', value: clientName(id) })),
          notes: ['업체 이름을 같이 말해 주세요.'],
          says: target.candidates.slice(0, 3).map((id) => `${clientName(id)} 서류함에 넣어 줘`),
        })
      } else if (asked === 'vault' && !docCo?.name) {
        // 어느 회사 서류인지 서류에서도 읽지 못했다(녹취 · 계약서 · 번호가 없는 인증서 …) — 엉뚱한 창으로 넘기지 않고 묻는다
        bot = say('어느 업체 서류인지 찾지 못했어요', {
          rows: [{ label: '파일', value: names }],
          notes: [
            '등록된 업체 가운데 이 서류의 회사를 찾지 못했어요(말한 이름 · 서류 속 이름 · 사업자등록번호로 찾아봤어요) — 고객 관리에 등록된 이름으로 다시 말해 주세요(예: "○○ 서류함에 넣어 줘").',
            '아직 등록하지 않은 업체라면 "이 서류로 업체 등록해 줘" 라고 하면 새 업체 등록 창이 서류로 칸을 채워요.',
          ],
          says: ['이 서류로 업체 등록해 줘'],
        })
      } else {
        // 등록된 업체에서 못 찾음(또는 새로 등록해 달라는 말) — 새 업체 등록 창으로(서류로 칸이 채워진다 · 등록하면 서류함까지)
        handNewClientDocs(handed)
        go = '/ops/clients?new=1'
        bot = say(asked === 'new' ? '새 업체 등록 창으로 넘겼어요 — 서류로 칸을 채워요' : '등록된 업체 가운데 이 서류의 회사를 찾지 못했어요 — 새 업체 등록 창으로 넘겼어요', {
          rows: [{ label: '파일', value: names }, ...coRow],
          notes: ['등록 창이 서류로 칸을 채워요 — [등록] 을 누르면 업체가 만들어지고 이 파일이 그 업체 서류함에 들어가요(아직 등록되지 않았어요).', ...(asked === 'new' ? [] : ['이미 등록된 업체라면 이름을 같이 말해 주세요(예: "○○ 서류함에 넣어 줘").'])],
        })
      }
      conv0 = withMessage(conv0, bot, nowIso())
      putConv(conv0)
      setActiveId(conv0.id)
      setText('')
      setFiles([])
      if (openVault) setVault(openVault)
      if (go) navigate(go)
      return
    }
    // D-890 글을 못 읽은 파일만 붙이고 다른 것을 물으면(요약해 줘 · 이거 뭐야) — AI 가 모르는 내용을 지어내지 않게 규칙이 답한다. 서류함에 넣기는 된다
    if (!plain && attach.length > 0 && attach.every((a) => a.unread) && !isKakaoTalk(question)) {
      const now1 = nowIso()
      const isNew1 = !convsRef.current.some((c) => c.id === start.id)
      const userMsg1: ChatMessage = { id: `m_${generateId()}`, role: 'user', text: question, at: now1, attachments: attach }
      const bound = start.clientId ? clientName(start.clientId) : ''
      const conv1 = withMessage(
        withMessage(isNew1 ? { ...start, title: titleFrom(question ? `${question} — ${attach[0].name}` : attach[0].name, attach), createdAt: now1 } : start, userMsg1, now1),
        vaultCard('이 파일은 글을 읽지 못했어요 — 내용으로는 답할 수 없어요', {
          heard: ['붙인 파일'],
          rows: [{ label: '파일', value: attach.map((a) => a.name).join(' · ') }],
          notes: ['암호가 걸렸거나 글자 인식이 안 된 스캔 · 사진일 수 있어요 — 내용을 지어내지 않으려고 AI 에 보내지 않았어요.', '서류함에는 넣을 수 있어요 — 아래 말을 누르거나 "○○ 서류함에 넣어 줘" 라고 말해 주세요(업체 화면의 서류 올리기와 같은 창이 열려요).'],
          says: [bound ? `${bound} 서류함에 넣어 줘` : '서류함에 넣어 줘'],
        }),
        nowIso(),
      )
      putConv(conv1)
      setActiveId(conv1.id)
      setText('')
      setFiles([])
      return
    }
    // D-761 말 한 마디로 일 시키기 — 화면 열기 · 할 일 넣기는 바로 · 급여 계산 · 콘텐츠 · 일정은 모듈이 먼저 결과(규칙) → AI 는 그 결과로 설명
    const planCtx: PlanContext = { today, clients, aliases: homeAliases(), focusClientId: start.clientId || undefined }
    // D-864 이어 묻는 짧은 말('내일은? · 주소는?') · 고쳐 말한 말('아니 다움에너지 · 오늘 말고 내일')은 이 대화의 앞 말을 이어받아 온전한 말로
    //   (오늘 대화창과 같은 함수 — 묻는 말만 · 못 이어받으면 그 말 그대로 대화가 받는다)
    if (question && !attach.length && !plain) {
      const find = screens.search
      const findsScreen = (said: string) => !!find && !!openCommandTarget(said, (q) => find(q, 3).filter((h) => !h.path.startsWith('/guide?')))
      const follow = followUp(question, lastSay.current[start.id] ?? null, Date.now(), { ...planCtx, opensScreen: (said) => (find ? findsScreen(said) : commandSubject(said) !== null), findsScreen, todoPending: todo.waiting })
      if (follow) question = follow.text
      // D-903 가리키는 말('거기 · 그 업체')로 이어받은 쓰는 일은 바로 하지 않고 한 번 누르게(오늘 대화창과 같은 규칙)
      if (follow?.confirm) planCtx.confirm = true
      lastSay.current[start.id] = { q: question, at: Date.now() }
      // D-869 찾기 · 오른쪽 판에서 이어 물어도 이 말을 이어받게
      rememberSaid(question)
    }
    // D-831 한 마디에 여러 일 — 첫 마디를 하고, 나머지는 입력칸에 넣어 둔다(대화는 한 번에 한 턴 — 보내기만 누르면 이어서)
    if (!attach.length && !plain) {
      const parts = planCtx.confirm ? null : compoundParts(question, planCtx)
      if (parts) {
        const rest = parts.slice(1).map((x) => x.text).join(' 그리고 ')
        await send(parts[0].text, [], base, false)
        setText((cur) => (cur.trim() ? cur : rest))
        showToast('이어서 할 말을 입력칸에 넣어 두었어요 — 보내기를 누르세요')
        return
      }
    }
    let plan: CommandPlan | null = (attach.length || plain) && !isKakaoTalk(question) ? null : planCommand(question, planCtx)
    if (plan?.kind === 'client-edit' && plan.cmd.fund?.do === 'submitted' && !clientAct.fundWaits(plan.cmd)) plan = planCommand(question, { ...planCtx, skip: ['client-edit'] })
    // D-797 · D-798 '보냈어 · 받았어' — 맞는 안내 · 서류가 없으면 가로채지 않고 그 말의 다음 뜻으로
    if (plan?.kind === 'sent-tick' || plan?.kind === 'doc-tick') {
      if (plan.kind === 'sent-tick' ? clientAct.runSent(question, plan.cmd) : clientAct.runDoc(question, plan.cmd)) {
        beginRule(start, question)
        setText('')
        todo.fold()
        todoEdit.fold()
        quick.fold()
        return
      }
      plan = planCommand(question, { ...planCtx, skip: ['sent-tick', 'doc-tick'] })
    }
    // D-891 서류 날짜 적기 — 서류함 그 칸의 발급일 · 유효기간(오늘 대화창과 같은 판)
    if (plan?.kind === 'doc-date') {
      if (clientAct.runDate(question, plan.cmd)) {
        beginRule(start, question)
        setText('')
        todo.fold()
        todoEdit.fold()
        quick.fold()
        return
      }
      plan = planCommand(question, { ...planCtx, skip: ['doc-date'] })
    }
    if (plan?.kind === 'open') {
      setText('')
      navigate(plan.path)
      showToast(plan.toast ?? `${plan.label} 화면을 열었어요`)
      return
    }
    // D-917 '이거 할 일로 넣어 줘' — 이 대화의 바로 앞 AI 답을 붙여 넣은 글처럼(오늘 대화창과 같은 함수)
    if (plan?.kind === 'answer-ref') {
      const last = [...start.messages].reverse().find((m) => m.role === 'assistant' && !m.error && m.answer)
      const got = last?.answer ? answerPaste(last.answer, plan.ref, today, clients, homeAliases(), start.clientId || null) : null
      if (!got) {
        setText('')
        showToast(last ? (plan.ref.want === 'note' ? '어느 업체 기록에 남길지 몰라요 — 업체 이름을 같이 말해 주세요' : '방금 답에서 할 일 줄을 찾지 못했어요 — 넣을 줄을 붙여 넣어 주세요') : '넣을 답이 아직 없어요 — 먼저 물어보거나 글을 붙여 넣어 주세요')
        return
      }
      plan = { kind: 'paste', cmd: got }
    }
    // D-1031 카톡 대화 — 골라 적는 창(AI 로 보내지 않는다 · 대화에 남기지 않는다)
    if (plan?.kind === 'kakao') {
      if (kakao.open(plan.text, plan.clientId)) setText('')
      return
    }
    // D-910 붙여 넣은 여러 줄 글 — 할 일 판 · 업체 기록 판(둘 다 한 번 누르게 · 오늘 대화창과 같은 길)
    if (plan?.kind === 'paste') {
      beginRule(start, question)
      setText('')
      todoEdit.close()
      clientAct.fold()
      if (plan.cmd.items.length) todo.start(question, plan.cmd.items, start.clientId, true)
      else todo.fold()
      if (plan.cmd.note) quick.run(question, { kind: 'paste-note', cmd: plan.cmd.note })
      else quick.fold()
      return
    }
    if (plan?.kind === 'todo') {
      beginRule(start, question)
      setText('')
      todoEdit.close()
      clientAct.fold()
      // D-920 한 글자 틀린 업체 이름('다음 에너지')은 고친 줄로 · 판에서 한 번 누르게
      const named = fixTodoNames(plan.items, clients, homeAliases())
      todo.start(question, named.items, start.clientId, plan.ask === true || named.fixed)
      return
    }
    // D-771 받았다는 말인데 안 받은 돈이 없으면 가로채지 않는다(보통 물음으로)
    if ((plan?.kind === 'fee' && clientAct.runFee(question, plan.cmd)) || (plan?.kind === 'stage' && clientAct.runStage(question, plan.cmd)) || (plan?.kind === 'client-edit' && clientAct.runEdit(question, plan.cmd))) {
      beginRule(start, question)
      setText('')
      todo.fold()
      todoEdit.fold()
      quick.fold()
      return
    }
    if (isQuickPlan(plan)) {
      beginRule(start, question)
      setText('')
      todo.fold()
      todoEdit.fold()
      clientAct.fold()
      quick.run(question, plan)
      return
    }
    if (plan?.kind === 'todo-edit') {
      beginRule(start, question)
      setText('')
      todo.fold()
      quick.fold()
      clientAct.fold()
      todoEdit.start(question, plan.cmd)
      return
    }
    // D-761 '일정 열어 줘' 처럼 화면 이름을 여는 말 — 오늘 대화창과 같은 규칙(맞는 화면이 분명할 때만 · AI 0)
    if (!plan && !attach.length && !plain) {
      const search: ScreenSearchFn | null = screens.search ?? (await screens.ensure().catch(() => null))
      // D-790 화면 쓰는 법을 묻는 말 — 사용법 안내의 그 메뉴 글로 바로(메뉴 안내 글 그대로 · AI 0 · 맞는 화면이 없으면 보통 물음으로)
      const guideOf = guideSubject(question)
      const guideHit = search && guideOf ? search(guideOf, 3).find((h) => h.kind === 'screen' && !h.path.startsWith('/guide') && !h.key.startsWith('extra:')) : undefined
      if (guideHit) {
        setText('')
        navigate(`/guide?m=${encodeURIComponent(guideHit.key)}`)
        showToast(`${guideHit.label} 쓰는 법 — 사용법 안내를 열었어요`)
        return
      }
      const target = search ? openCommandTarget(question, (q) => search(q, 3).filter((h) => !h.path.startsWith('/guide?'))) : null
      if (target) {
        setText('')
        navigate(target.path)
        showToast(`${target.label} 화면을 열었어요`)
        return
      }
      // D-916 업체 이름이 조금 틀리게 들어온 말 — 고친 말이 길잡이에 읽히면 '혹시 ○○ 말씀이세요?' 한 장(오늘 대화창과 같은 함수)
      const fix = nearClientFix(question, clients, homeAliases())
      if (fix && planCommand(fix.fixed, planCtx)) {
        setText('')
        todo.fold()
        todoEdit.fold()
        clientAct.fold()
        quick.run(question, { kind: 'name-fix', cmd: fix })
        return
      }
    }
    todo.fold()
    todoEdit.fold()
    quick.fold()
    clientAct.fold()
    // D-907 AI 로 가는 말 — 앞서 규칙으로 한 일의 기록은 여기서 끝(뒤늦게 끝난 한 장을 이 말 뒤에 적지 않게)
    ruleLog.current = null
    const now = nowIso()
    const isNew = !convsRef.current.some((c) => c.id === start.id)
    const userMsg: ChatMessage = { id: `m_${generateId()}`, role: 'user', text: question, at: now, ...(attach.length ? { attachments: attach } : {}) }
    const prior = start.messages.filter((m) => !m.error)
    let conv = withMessage(isNew ? { ...start, title: titleFrom(question, attach), createdAt: now } : start, userMsg, now)
    putConv(conv)
    setActiveId(conv.id)
    setText('')
    setFiles([])
    /** D-748 · D-768 매출 · 비용 화면이 쓰는 자료(물을 때만 읽는다) */
    const loadMoney = async () => {
      const f = await import('../services/finance/financeStore')
      const [subscriptions, expenses, settings, incomes] = await Promise.all([f.listSubscriptions(ws), f.listExpenses(ws), f.loadSettings(ws), f.listIncomes(ws)])
      return { subscriptions, expenses, settings, incomes }
    }
    const abort = new AbortController()
    setBusyOf(conv.id, () => ({ convId: conv.id, startedAt: Date.now(), sent: null, abort }))
    const ask = question || '첨부한 글을 정리해 줘'
    /** 모듈을 돌릴 때 넘기는 것 — 말로 시킨 것 · AI 가 알아들은 시킬 말(D-897)이 같은 값으로 */
    const cmdOpts = () => ({ workspaceId: ws, today, clients, records: clients, usable: (k: string) => featureUsable(ent, k), loadMoney, loadGrants: () => loadGrantNotices(ws), loadUploads: () => loadUploadWaiting(ws), sender: senderLine, bank: bankLine, loadJournal: async () => (journalRead ? journal : listJournal(ws)), loadMemories: async () => memories, source: 'assistant' as const, blind: viewing, path: `/assistant?c=${conv.id}`, seenIf: () => mountedRef.current && activeIdRef.current === conv.id && document.visibilityState === 'visible' })
    // 모듈 결과 — 대화에 '도우미' 결과 한 장으로 먼저(AI 를 못 써도 답이 비지 않게)
    let moduleResult: CommandResult | null = null
    if (runnable(plan)) {
      try {
        moduleResult = await runCommand(plan, cmdOpts())
      } catch {
        moduleResult = null
      }
      if (moduleResult) {
        speakResult(moduleResult.title)
        conv = withMessage(currentConv(conv.id) ?? conv, { id: `m_${generateId()}`, role: 'assistant', text: moduleResult.title, at: nowIso(), command: moduleResult, note: '모듈 계산(규칙)' }, nowIso())
        putConv(conv)
        // 일정 묻기 · 업체 한 줄(사람 이름 · 전화) · 계산이 안 된 것은 결과 한 장으로 끝(AI 를 다시 부르지 않는다) — 업체 판정은 자료가 모자라도 AI 가 이어서 설명
        if (cardOnly(plan) || (!moduleResult.ok && plan?.kind !== 'client')) {
          setBusyOf(conv.id, () => undefined)
          return
        }
      }
    }
    const job = startJob({ label: `AI 비서 · ${titleFrom(question, attach).slice(0, 40)}`, source: 'assistant', path: `/assistant?c=${conv.id}`, detail: '답 쓰는 중', stop: () => abort.abort(), seenIf: () => mountedRef.current && activeIdRef.current === conv.id && document.visibilityState === 'visible' })
    try {
      const { buildTurnContext, runTurn } = await import('../services/assistant/turn')
      const ctx = await buildTurnContext({
        question: ask,
        attachments: attach,
        prior,
        memories: memRef.current,
        clients,
        journal,
        journalRead,
        clientId: conv.clientId,
        today,
        activities,
        // D-748 물음이 고객 전체 · 내 돈을 가리킬 때만 — 고객 관리 카드 띠와 같은 권한 · 매출 · 비용 화면과 같은 자료
        usable: (k: string) => featureUsable(ent, k),
        loadMoney,
        // 업체 판정 · 돈은 '물어본 업체' · '돈' 묶음에 같은 칸이 이미 있다(두 번 보내지 않는다)
        extra: moduleResult && plan?.kind !== 'client' && plan?.kind !== 'money' && plan?.kind !== 'week' && plan?.kind !== 'history' ? [commandSection(moduleResult)] : undefined,
      })
      setBusyOf(conv.id, (b) => (b ? { ...b, sent: ctx.sent } : b))
      const res = await runTurn(ctx, moduleResult ? `${ask}\n(위 '모듈 계산 결과' 의 숫자 · 글은 그대로 두고, 무엇부터 하면 좋은지 · 조심할 점만 짧게 덧붙여 줘)` : ask, abort.signal, (t) => setBusyOf(conv.id, (b) => (b ? { ...b, preview: t } : b)))
      const split = splitAnswer(res.answer, '')
      // D-897 AI 가 알아들은 '시킬 말' — 길잡이(규칙)가 읽을 수 있을 때만 쓴다. 읽기만 하는 한 장은 그 자리에서 바로 보여 주고,
      //   쓰는 일 · 화면을 옮기는 일은 답 아래 [바로 하기] 한 번(AI 가 잘못 알아들었을 수 있다 — 실행은 언제나 같은 길잡이 · 같은 화면 함수)
      const fileTalk = attach.length > 0 || prior.some((m) => (m.attachments?.length ?? 0) > 0)
      const findScreen = screens.search
      const doSteps = moduleResult
        ? []
        : doSaysOf(split.dos, question, planCtx, { hasFile: fileTalk, opensScreen: (said) => !!findScreen && !!openCommandTarget(said, (q) => findScreen(q, 3).filter((h) => !h.path.startsWith('/guide?'))) })
      const doSay = doSteps.length === 1 ? doSteps[0] : null
      let doCard: CommandResult | null = null
      if (doSay?.auto && runnable(doSay.plan)) {
        try {
          doCard = await runCommand(doSay.plan, cmdOpts())
        } catch {
          doCard = null
        }
      }
      // D-901 여러 걸음 — 차례를 지킨다: 앞쪽의 읽기만 하는 걸음은 그 자리에서 한 장씩 · 첫 쓰는 일(화면 이동)부터는 한 번씩 누르게
      //   (뒤에 오는 읽기도 눌러서 — '일정 넣고 그날 일정 보여 줘' 는 넣은 뒤에 봐야 맞는 한 장이다)
      const stepCards: { say: string; card: CommandResult }[] = []
      const stepTaps: string[] = []
      if (doSteps.length > 1) {
        const parts = splitSteps(doSteps)
        for (const st of parts.shown) {
          let card: CommandResult | null = null
          if (runnable(st.plan)) {
            try {
              card = await runCommand(st.plan, cmdOpts())
            } catch {
              card = null
            }
          }
          // 못 보여 준 걸음은 버리지 않고 누르게 남긴다
          if (card) stepCards.push({ say: st.say, card })
          else stepTaps.push(st.say)
        }
        stepTaps.push(...parts.taps.map((x) => x.say))
      }
      // D-788 답도 소리로 — 켜 둔 사람만 · 첫 두 문장(모듈 결과 한 장을 이미 읽었으면 겹쳐 읽지 않는다)
      if (!moduleResult) speakResult(answerSpeech(split.body))
      // 기억 — 답이 고른 것 + "기억해 줘: …" (이미 있는 것 · 겹침 빼고 · 첨부면 '배운 것')
      const explicit = explicitMemory(question)
      const found = [...split.memories, ...(explicit ? [{ text: explicit, ref: '' }] : [])]
      const fresh = freshMemories(found, memRef.current).slice(0, attach.length ? 5 : 3)
      const tried: Memory[] = fresh.map((f) => ({
        id: `aim_${generateId()}`,
        text: f.text,
        clientId: res.idOf(f.ref) ?? conv.clientId ?? '',
        owner,
        kind: explicit && f.text === explicit ? 'manual' : attach.length ? 'knowledge' : 'fact',
        source: { conversationId: conv.id, title: conv.title },
        pinned: false,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      }))
      const botMsg: ChatMessage = {
        id: `m_${generateId()}`,
        role: 'assistant',
        text: split.body,
        at: nowIso(),
        answer: res.answer,
        provider: res.run.provider,
        model: res.run.servedModel || res.run.model,
        ms: res.run.ms,
        note: sentLine(ctx.sent),
        ...(res.run.basis?.length ? { basis: res.run.basis } : {}),
        // D-883 AI 는 OS 의 자료를 바꾸지 못한다 — '넣었습니다 · 옮겼습니다' 라고 답하면 화면이 한 줄을 붙인다(모듈이 한 일의 설명은 빼고)
        ...(!moduleResult && claimsAction(split.body) ? { claim: true as const } : {}),
        ...(doSay ? { doSay: doSay.say, ...(doCard ? { doAuto: true as const } : {}) } : {}),
        ...(stepCards.length ? { doShown: stepCards.map((x) => x.say) } : {}),
        ...(stepTaps.length ? { doSteps: stepTaps } : {}),
      }
      // 답부터 남긴다 — 기억을 저장하는 사이 창을 닫아도 답은 대화에 있다
      conv = withMessage(currentConv(conv.id) ?? conv, botMsg, nowIso())
      putConv(conv)
      // D-1022 '기억했어요' 는 저장된 것만 — 못 저장한 기억을 했다고 하지 않는다
      const kept = await Promise.allSettled(tried.map((m) => saveMemory(ws, m)))
      const mems = tried.filter((_, i) => kept[i].status === 'fulfilled')
      if (mems.length) setMemories((list) => [...mems, ...list])
      if (mems.length) {
        conv = replaceMessage(currentConv(conv.id) ?? conv, botMsg.id, { memoryIds: mems.map((m) => m.id) }, nowIso())
        putConv(conv)
      }
      if (mems.length < tried.length) showToast(explicit ? '기억하지 못했어요 — 인터넷을 확인하고 다시 말해 주세요' : `이번 답에서 배운 것 ${tried.length - mems.length}개를 저장하지 못했어요`)
      if (doSay && doCard) {
        // 읽기만 하는 한 장 — AI 답 바로 아래에(규칙 계산 그대로 · 이어 묻는 말은 이 말을 이어받는다)
        // (방금 넣은 AI 답 바로 뒤 — 화면 상태가 아직 안 바뀌었으니 방금 만든 대화에 잇는다. 상태에서 다시 읽으면 AI 답이 빠진 옛 대화에 붙는다)
        conv = withMessage(conv, { id: `m_${generateId()}`, role: 'assistant', text: doCard.title, at: nowIso(), command: doCard, note: `AI 가 알아들은 말 “${doSay.say}” · 모듈 계산(규칙)` }, nowIso())
        putConv(conv)
        lastSay.current[conv.id] = { q: doSay.say, at: Date.now() }
        rememberSaid(doSay.say)
      }
      if (stepCards.length) {
        for (const x of stepCards) conv = withMessage(conv, { id: `m_${generateId()}`, role: 'assistant', text: x.card.title, at: nowIso(), command: x.card, note: `AI 가 알아들은 말 “${x.say}” · 모듈 계산(규칙)` }, nowIso())
        putConv(conv)
        const lastShown = stepCards[stepCards.length - 1].say
        lastSay.current[conv.id] = { q: lastShown, at: Date.now() }
        rememberSaid(lastShown)
      }
      job.done({ detail: '답했어요' })
      // 문서를 만들었으면 오른쪽 판에 바로 연다(Claude 처럼) — 지금 그 대화를 보고 있을 때만
      if (split.docs.length && activeIdRef.current === conv.id) setPanel({ kind: 'doc', msgId: botMsg.id, index: 0 })
    } catch (e) {
      const msg = e instanceof AssistError ? e.message : '답을 받지 못했어요 — 다시 보내 주세요.'
      if (e instanceof AssistError && e.code === 'aborted') job.stopped()
      else if (moduleResult) {
        // 모듈 결과는 이미 대화에 있다 — AI 설명만 못 붙인 것(오류 줄을 더하지 않는다)
        job.fail('설명은 못 붙였어요 — 결과는 대화에 있어요')
      } else {
        job.fail(msg)
        conv = withMessage(currentConv(conv.id) ?? conv, { id: `m_${generateId()}`, role: 'assistant', text: '', at: nowIso(), error: msg }, nowIso())
        putConv(conv)
      }
    } finally {
      setBusyOf(conv.id, () => undefined)
    }
  }
  sendRef.current = send

  const retry = (errorId: string) => {
    const c = active
    const at = c.messages.findIndex((m) => m.id === errorId)
    const user = [...c.messages.slice(0, at)].reverse().find((m) => m.role === 'user')
    if (!user) return
    const trimmed: Conversation = { ...c, messages: c.messages.filter((m) => m.id !== errorId && m.id !== user.id) }
    putConv(trimmed, false)
    void send(user.text, user.attachments ?? [], trimmed)
  }

  const findMsg = (msgId: string) => active.messages.find((m) => m.id === msgId)

  // D-721 대화 이름 바꾸기(제목을 누르면 그 자리에서) — 빈 이름 · 같은 이름이면 그대로
  const [renaming, setRenaming] = useState(false)
  useEffect(() => setRenaming(false), [activeId])
  const finishRename = (v: string) => {
    setRenaming(false)
    const t = v.replace(/\s+/g, ' ').trim().slice(0, 80)
    if (!t || t === active.title || !convsRef.current.some((c) => c.id === active.id)) return
    putConv({ ...active, title: t, updatedAt: nowIso() })
    showToast('대화 이름을 바꿨어요')
  }

  // D-720 마지막 물음 고쳐서 다시 묻기 — 질문칸에 그 물음 · 첨부를 올리고, 보내면 그 물음부터 뒤를 바꾼다
  const [editingId, setEditingId] = useState<string | null>(null)
  // 다른 대화로 옮기면 고치던 것은 그만(질문칸 글은 그대로)
  useEffect(() => setEditingId(null), [activeId])
  const editLast = (userId: string) => {
    const u = findMsg(userId)
    if (!u || busy) return
    setText(u.text)
    setFiles(u.attachments ?? [])
    setEditingId(userId)
    setTimeout(() => inputRef.current?.focus(), 0)
  }
  // D-759 · D-761 말로 적기 — 조용해도 3분까지 · 파동 · [✓] 끝 · [✕] 버림 · 듣는 중 [보내기] = 끝 + 보내기(오늘 대화창과 같은 마이크)
  const [micBase, setMicBase] = useState('')
  const sendAfterMic = useRef(false)
  const dict = useDictation((said: string, why: DictationEnd) => {
    const full = joinSpoken(micBase, said)
    setText(full)
    if (why === 'idle') showToast('3분 동안 말이 없어 받아 적기를 멈췄어요 — 적은 글은 그대로예요')
    else if (why === 'max') showToast('10분이 지나 받아 적기를 멈췄어요 — 이어서 말하려면 마이크를 다시 눌러 주세요')
    else if (why === 'hidden') showToast('화면을 벗어나 받아 적기를 멈췄어요 — 적은 글은 그대로예요')
    if (sendAfterMic.current) {
      sendAfterMic.current = false
      if (full.trim()) void send(full)
    }
  })
  const listening = dict.listening
  const { error: micError, clearError: clearMicError } = dict
  useEffect(() => {
    if (!micError) return
    showToast(micError)
    clearMicError()
  }, [micError, clearMicError, showToast])
  const liveText = listening ? joinSpoken(micBase, dict.text, dict.interim) : text
  const startMic = () => {
    setMicBase(text)
    sendAfterMic.current = false
    dict.start()
  }
  const cancelMic = () => {
    sendAfterMic.current = false
    dict.cancel()
    setText(micBase)
  }

  const submit = () => {
    if (listening) {
      sendAfterMic.current = true
      dict.stop('user')
      return
    }
    if (hearing || reading) return
    if (editingId) {
      const idx = active.messages.findIndex((m) => m.id === editingId)
      setEditingId(null)
      if (idx >= 0 && (text.trim() || files.length)) {
        // D-883 고치기 전의 물음 · 답도 지우지 않고 남긴다('다시 묻기 전' — AI 에는 앞선 대화로 보내지 않는다)
        const trimmed: Conversation = { ...active, messages: active.messages.map((m, i) => (i >= idx ? { ...m, old: true as const } : m)) }
        putConv(trimmed, false)
        void send(text, files, trimmed)
        return
      }
    }
    void send(text)
  }

  const act: AnswerActions = {
    say: (t) => {
      setText(t)
      window.setTimeout(() => inputRef.current?.focus(), 0)
    },
    openDoc: (msgId, index) => setPanel({ kind: 'doc', msgId, index }),
    undoMemory: (msgId, memoryId) => {
      // D-1022 저장된 곳에서 빠진 뒤에만 뺐다고 한다(못 뺐는데 뺐다고 하면 그 기억이 다음 답에도 계속 쓰인다)
      void removeMemory(ws, memoryId).then(
        () => {
          setMemories((list) => list.filter((m) => m.id !== memoryId))
          const m = findMsg(msgId)
          if (m) putConv(replaceMessage(currentConv(active.id) ?? active, msgId, { memoryIds: (m.memoryIds ?? []).filter((x) => x !== memoryId) }, nowIso()))
          showToast('기억에서 뺐어요')
        },
        () => showToast('기억에서 빼지 못했어요 — 잠시 뒤 다시 눌러 주세요'),
      )
    },
    addTodo: (msgId, index) => {
      const m = findMsg(msgId)
      const item = m?.answer?.items[index]
      const key = `${msgId}:${index}`
      // D-1025 넣는 중 · 이미 넣은 줄은 또 넣지 않는다(답을 기다리는 사이 두 번 누르면 두 줄이 됐다)
      if (!m || !item || addingTodo.current.has(key) || m.doneTodos?.includes(index)) return
      addingTodo.current.add(key)
      void (async () => {
        try {
          const due = dueFromWhen(item.when, today)
          await createJournalEntry(ws, auth?.session?.user.id ?? null, { entryType: 'follow_up', entryDate: today, content: todoText(item), clientId: active.clientId || null, dueDate: due })
          putConv(replaceMessage(currentConv(active.id) ?? active, msgId, { doneTodos: [...new Set([...(currentConv(active.id)?.messages.find((x) => x.id === msgId)?.doneTodos ?? m.doneTodos ?? []), index])] }, nowIso()))
          showToast(due === today ? '오늘 할 일에 넣었어요' : `할 일에 넣었어요 · 기한 ${due.slice(5).replace('-', '/')}`)
          void listJournal(ws).then(setJournal).catch(() => undefined)
        } catch {
          showToast('할 일을 넣지 못했어요 — 잠시 뒤 다시 눌러 주세요.')
        } finally {
          addingTodo.current.delete(key)
        }
      })()
    },
    ask: (t) => void send(t, []),
    // D-901 여러 걸음 가운데 하나 — 누른 걸음을 그 답에 적어 두고(단추가 사라진다) 그 말을 길잡이로 보낸다(실행은 말로 시킨 것과 같은 길)
    doStep: (msgId, say) => {
      const m = findMsg(msgId)
      const i = (m?.doSteps ?? []).indexOf(say)
      if (!m || i < 0 || busy) return
      const next = replaceMessage(currentConv(active.id) ?? active, msgId, { doDone: [...(m.doDone ?? []), i] }, nowIso())
      putConv(next)
      void send(say, [], next)
    },
    copy: (t) => void copyText(t).then((ok) => showToast(ok ? '복사했어요' : '복사하지 못했어요')),
    retry,
    // D-720 마지막 답 다시 쓰기 — 같은 물음 · 같은 첨부로 새 답(기억은 겹치면 안 넣음)
    regenerate: (msgId) => {
      if (busy) return
      // D-883 예전 물음 · 답을 지우지 않는다(대표: "얘기한 내역은 다 쌓여야") — '다시 묻기 전' 으로 남기고 같은 물음을 새로 보낸다
      const c = active
      const at = c.messages.findIndex((m) => m.id === msgId)
      const user = [...c.messages.slice(0, at)].reverse().find((m) => m.role === 'user')
      if (!user) return
      // 그 물음부터 그 답까지(사이의 규칙 결과 한 장도) 한 묶음으로 '다시 묻기 전'
      const from = c.messages.findIndex((m) => m.id === user.id)
      const kept: Conversation = { ...c, messages: c.messages.map((m, i) => (i >= from && i <= at ? { ...m, old: true as const } : m)) }
      putConv(kept, false)
      void send(user.text, user.attachments ?? [], kept)
    },
  }

  const openDoc = panel?.kind === 'doc' ? findMsg(panel.msgId) : undefined
  const openAct = panel?.kind === 'activityDoc' ? activities.find((a) => a.id === panel.id) : undefined
  /** D-712 [이 글로 대화] — 화면에서 한 일을 첨부한 새 대화(업체가 있으면 그 업체로 묶는다) */
  const startFromActivity = (a: ActivityEntry) => {
    startNew()
    if (a.clientId) setDraftConv(newConv(owner, a.clientId))
    setFiles([{ name: `${a.label || '화면'} · ${a.title}`.slice(0, 120), chars: a.body.length, text: a.body }])
    showToast('이 글을 붙였어요 — 무엇을 할지 적어 보내세요(예: 더 짧게 다듬어 줘)')
  }
  const docItem = openDoc ? splitAnswer(openDoc.answer ?? null, openDoc.text).docs[panel?.kind === 'doc' ? panel.index : 0] : undefined

  // D-719 문서 → 업체 기록(업체 화면 '모듈 결과' · 활동 기록 · 다른 기기 · 같이 쓰는 사람) — 대화가 묶인 업체로. 안 묶였으면 먼저 고르게
  const [attaching, setAttaching] = useState(false)
  const attachDoc = async (from: { kind: 'doc' } | { kind: 'act'; a: ActivityEntry }) => {
    if (attaching) return
    if (from.kind === 'doc' && (panel?.kind !== 'doc' || !docItem)) return
    const cid = from.kind === 'act' ? from.a.clientId : active.clientId
    if (!cid) {
      setPickOpen(true)
      showToast('먼저 [업체 묶기] 로 업체를 골라 주세요 — 고른 뒤 다시 누르면 붙어요')
      return
    }
    setAttaching(true)
    try {
      const [{ saveClient, withToolResult }, { assistantToolResult }] = await Promise.all([import('../services/clientOpsService'), import('../services/assistant/attachClient')])
      const rec = (await listClients(ws)).find((c) => c.id === cid)
      if (!rec) throw new Error('업체 기록을 찾지 못했어요 — 업체 목록에서 확인해 주세요.')
      const input =
        from.kind === 'act'
          ? { title: from.a.title, body: from.a.body, actId: from.a.id, label: from.a.label, at: nowIso() }
          : { title: docItem?.title ?? '', body: docItem?.body ?? '', convId: active.id, at: nowIso() }
      await saveClient(withToolResult(rec, assistantToolResult(input)))
      showToast(`${rec.companyName} 기록에 붙였어요 — 업체 화면 '모듈 결과' 에 있어요`)
    } catch (e) {
      showToast(errorText(e, '업체 기록에 붙이지 못했어요 — 잠시 뒤 다시 눌러 주세요.'))
    } finally {
      setAttaching(false)
    }
  }

  const saveDoc = (body: string) => {
    if (panel?.kind !== 'doc' || !openDoc?.answer || !docItem) return
    const items = openDoc.answer.items.map((it) => (it === docItem ? { ...it, body } : it))
    // D-1025 '저장했어요' 는 저장이 끝난 뒤에만
    const next = replaceMessage(currentConv(active.id) ?? active, openDoc.id, { answer: { ...openDoc.answer, items } }, nowIso())
    putConv(next, false)
    void saveConversation(ws, next).then(
      () => showToast('문서를 고쳐 저장했어요'),
      () => showToast('고친 문서를 저장하지 못했어요 — 이 화면에는 남아 있어요. 잠시 뒤 다시 저장해 주세요.'),
    )
  }

  // D-717 녹음 파일 → 80초 조각 → 서버 받아 적기(대표만) → '[m:ss] 말' 글을 첨부로
  const runHear = async (file: File) => {
    setPendingAudio(null)
    const ctrl = new AbortController()
    hearAbort.current = ctrl
    setHearing({ name: file.name, done: 0, total: 0 })
    try {
      const [af, { callAssistRetry }, { heardRunOk }] = await Promise.all([import('../services/assistant/audioFile'), import('../services/aiAssist/retry'), import('../services/meetingRecord')])
      const mono = await af.decodeToMono(file)
      if (mono.length / af.AUDIO_FILE_RATE > AUDIO_FILE_MAX_SEC) throw new Error('2시간까지 받아 적어요. 나눠서 넣어 주세요.')
      const plan = af.chunkPlan(mono.length)
      const lines: import('../services/assistant/audioFile').FileHeard[] = []
      const failed: import('../services/assistant/audioFile').AudioChunkPlan[] = []
      for (const c of plan) {
        if (ctrl.signal.aborted) break
        setHearing({ name: file.name, done: c.index, total: plan.length })
        const part = mono.subarray(c.from, c.to)
        if (af.isQuiet(part)) continue
        try {
          const { value } = await callAssistRetry({
            req: { assistId: 'assistant.transcribe', page: 'today', choice: null, context: af.fileTranscribeContext(file.name, c.index, plan.length, c.start, today), audio: { mime: 'audio/wav', data: af.bytesToBase64(af.encodeWav16(part)), index: c.index, start: c.start }, signal: ctrl.signal, origin: 'panel' },
            parse: heardRunOk,
            hint: '[출력 형식] 의 JSON 하나로만 다시 — 받아 적은 말은 items 의 body 에',
            missMessage: '받아 적은 글을 읽지 못했어요',
          })
          lines.push(...af.fileLinesOf(value.structured, c.start))
        } catch (e) {
          if (ctrl.signal.aborted) break
          // 키 · 권한 · 한도처럼 다음 조각도 똑같이 막힐 것은 바로 멈춘다
          if (e instanceof AssistError && ['setup_needed', 'forbidden', 'login_required', 'quota_exceeded', 'provider_not_allowed'].includes(e.code)) throw e
          failed.push(c)
        }
      }
      const stopped = ctrl.signal.aborted
      if (!lines.length) {
        showToast(`${file.name} — ${stopped ? '멈췄어요(받아 적은 말이 없어요).' : failed.length ? '받아 적지 못했어요 — 잠시 뒤 다시 넣어 주세요.' : '말소리를 찾지 못했어요.'}`)
        return
      }
      const body = af.fileHeardText(lines, failed)
      setFiles((cur) => [...cur, { name: `${file.name} · 받아 적음`.slice(0, 120), chars: body.length, text: body.slice(0, MAX_ATTACH) }].slice(0, 3))
      setText((t) => (t.trim() ? t : '녹음 핵심만 정리하고 배운 것은 기억해 줘'))
      showToast(stopped ? '멈춘 곳까지 받아 적어 붙였어요' : failed.length ? `받아 적어 붙였어요 — ${failed.length}개 구간은 못 받아 적었어요` : '받아 적어 붙였어요 — 보내면 정리해요')
    } catch (e) {
      showToast(e instanceof AssistError ? `${file.name} — ${e.message}` : attachFailText(file.name, e))
    } finally {
      hearAbort.current = null
      setHearing(null)
    }
  }

  const addFiles = async (list: FileList | null) => {
    if (!list) return
    const next: ChatAttachment[] = []
    const keepUnread = (f: File, why: string) => {
      const fid = `f_${generateId()}`
      keepAttachFile(fid, { file: f, text: '' })
      next.push({ name: f.name.slice(0, 120), chars: 0, text: UNREAD_ATTACH_TEXT, fid, unread: true })
      showToast(`${f.name} — ${why}. 내용으로 답할 수는 없지만 서류함에는 넣을 수 있어요("○○ 서류함에 넣어 줘").`)
    }
    for (const f of Array.from(list).slice(0, 3)) {
      const how = attachReadOf(f)
      if (how === 'audio') {
        // 녹음 받아 적기는 대표만(서버 단추도 대표만 · Gemini 만) — 팀장 계정은 예전처럼 안내 한 줄
        if (access !== 'owner' || hearing) {
          showToast(`${f.name} — ${hearing ? '받아 적는 중이에요 — 끝나면 넣어 주세요.' : AUDIO_HINT}`)
          continue
        }
        if (f.size > AUDIO_FILE_MAX_BYTES) {
          showToast(`${f.name} — 너무 커요(200MB 까지). 나눠서 넣어 주세요.`)
          continue
        }
        const sec = await audioDurationOf(f)
        if (sec !== null && sec > AUDIO_FILE_MAX_SEC) {
          showToast(`${f.name} — 2시간까지 받아 적어요. 나눠서 넣어 주세요.`)
          continue
        }
        setPendingAudio({ file: f, sec })
        continue
      }
      if (f.size > ATTACH_MAX_BYTES) {
        showToast(`${f.name} — 너무 커요(20MB 까지). 나눠서 넣어 주세요.`)
        continue
      }
      try {
        let raw = ''
        if (how === 'plain') raw = await f.text()
        else {
          setReading({ name: f.name, label: '여는 중', ratio: 0 })
          const { extractTextFromFile } = await import('../services/docTextExtract')
          const r = await extractTextFromFile(f, (ratio, label) => setReading({ name: f.name, label, ratio }), { pdfPages: ATTACH_PDF_PAGES })
          raw = r.text
          if (r.note) showToast(`${f.name} — ${r.note}`)
        }
        const t = cleanAttachText(raw, f.name)
        if (!t) {
          // D-890 글을 못 읽은 서류(스캔 · 사진)도 붙여 둔다 — 내용으로 답할 수는 없지만 서류함에는 넣을 수 있다
          if (keepableUnread(f)) keepUnread(f, '글자를 읽지 못했어요(스캔 · 사진일 수 있어요)')
          else showToast(`${f.name} — 읽을 글이 없어요. 글이 든 파일인지 확인해 주세요.`)
          continue
        }
        // D-883 원본 파일은 이 탭의 메모리에 — '서류함에 넣어 줘' 가 그 업체 서류 올리기로 넘길 때 쓴다(저장하지 않는다)
        const fid = `f_${generateId()}`
        keepAttachFile(fid, { file: f, text: raw })
        next.push({ name: f.name.slice(0, 120), chars: t.length, text: t.slice(0, MAX_ATTACH), fid })
      } catch (e) {
        // D-890 암호가 걸린 PDF · 깨진 파일 · 글자 인식 실패 — 까닭을 알리고, 서류 꼴이면 붙여 둔다(서류함에는 넣을 수 있다)
        if (keepableUnread(f)) {
          const msg = e instanceof Error && /[가-힣]/.test(e.message) ? e.message.replace(/[.\s]+$/, '') : '글자를 읽지 못했어요'
          keepUnread(f, msg)
        } else showToast(attachFailText(f.name, e))
      } finally {
        setReading(null)
      }
    }
    // D-889 서류함에 넣으라고 했는데 파일이 없어 못 한 뒤라면 — 붙이자마자 그 일을 이어서 한다(다시 말하거나 보내기를 누르지 않아도)
    const waitingVault = pendingVault.current[active.id]
    if (next.length && waitingVault && Date.now() - waitingVault.at < PENDING_VAULT_MS && !busyMap[active.id]) void sendRef.current('', next, undefined, false)
    else if (next.length) setFiles((cur) => [...cur, ...next].slice(0, 3))
    if (fileRef.current) fileRef.current.value = ''
  }

  const setClientTag = (id: string) => {
    setPickOpen(false)
    setPickQ('')
    if (convsRef.current.some((c) => c.id === active.id)) putConv({ ...active, clientId: id, updatedAt: nowIso() })
    else setDraftConv({ ...active, clientId: id })
  }

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // 한글 조합 중 Enter 는 글자 확정 — 보내지 않는다
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      submit()
    }
  }

  const picked = useMemo(() => {
    const q = pickQ.trim()
    const live = clients.filter((c) => !c.archivedAt)
    return (q ? live.filter((c) => c.companyName.includes(q)) : live).slice(0, 8)
  }, [clients, pickQ])

  const blocked = access === 'no' || access === 'setup' || viewing
  const elapsed = busy ? Math.max(0, Math.round((Date.now() - busy.startedAt) / 1000)) : 0
  const lastBot = [...active.messages].reverse().find((m) => m.role === 'assistant' && !m.error)
  const lastUserId = [...active.messages].reverse().find((m) => m.role === 'user')?.id ?? ''
  const empty = active.messages.length === 0 && !busy
  // D-716 빈 화면 '오늘 먼저' — 묻기 전에 먼저 꺼내 주는 한 줄(규칙)
  // D-727 오늘 [보낼 안내] 판과 같은 목록의 수 — '오늘 먼저' 한 줄에 같이(누르면 보낼 안내 목록도 같이 보냄)
  const noticeCount = useMemo(() => (empty ? outboundNotices(clients, today, '', clients, journalRead ? journal : null).length : 0), [empty, clients, journal, journalRead, today])
  // D-915 맡긴 일(D-909) — 다 된 것 · 남은 것 수(그 화면 값 그대로 — goalsOf)
  const goalCount = useMemo(() => {
    if (!empty) return undefined
    const rows = goalsOf(journal, clients, today)
    return rows.length ? { open: rows.length, done: rows.filter((r) => r.state?.done).length } : undefined
  }, [empty, journal, clients, today])
  const brief = useMemo(() => (empty && !blocked ? briefChips({ journal, activities, convs, today, now: new Date(), activeId: active.id, notices: noticeCount, goals: goalCount }) : []), [empty, blocked, journal, activities, convs, today, active.id, noticeCount, goalCount])
  // D-738 날짜에 맞춘 질문 단추(달 초 · 주말 · 월요일엔 주간 · 월간 정리) — '오늘 먼저' 할 일 줄이 있으면 첫 단추(오늘 뭐부터)는 빠진다
  const suggestBase = suggestFor(today)
  const suggest = brief.some((b) => b.key === 'todo') ? suggestBase.slice(1) : suggestBase
  const runBrief = (b: BriefChip) => {
    if (b.key === 'todo' || b.key === 'goal') void send(b.ask, [])
    else if (b.key === 'conv') {
      setActiveId(b.convId)
      setPanel(null)
    } else {
      const a = activities.find((x) => x.id === b.actId)
      if (a) startFromActivity(a)
    }
  }

  return (
    <div
      ref={rootRef}
      className="relative flex h-[calc(100dvh-10.75rem)] min-h-[440px] overflow-hidden rounded-(--radius-panel) border border-slate-200 bg-white lg:h-[calc(100dvh-11rem)]"
      // D-724 파일을 끌어다 놓으면 [파일 넣기] 와 같은 길(Claude 처럼)
      onDragOver={(e) => {
        if (blocked || !e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        if (!dropping) setDropping(true)
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target || !e.currentTarget.contains(e.relatedTarget as Node | null)) setDropping(false)
      }}
      onDrop={(e) => {
        if (blocked || !e.dataTransfer.files.length) return
        e.preventDefault()
        setDropping(false)
        void addFiles(e.dataTransfer.files)
      }}
      data-testid="assistant-page"
    >
      {dropping ? (
        <div className="pointer-events-none absolute inset-2 z-40 flex items-center justify-center rounded-(--radius-panel) border-2 border-dashed border-violet-400 bg-white/90" data-testid="as-drop">
          <p className="t-card text-violet-700">여기에 놓으면 대화에 넣어요 — 녹취록 · 서류 · 사진 · 녹음</p>
        </div>
      ) : null}
      {listShown ? (
        <aside className="absolute inset-0 z-30 bg-white lg:static lg:z-auto lg:w-72 lg:shrink-0 lg:border-r lg:border-slate-200">
          <ConversationList
            list={convs}
            activeId={activeId}
            today={today}
            clientName={clientName}
            onPick={(id) => {
              setActiveId(id)
              setPanel(null)
              if (window.matchMedia('(max-width: 1023px)').matches) setListOpen(false)
            }}
            onNew={() => startNew()}
            onRemove={(id) => {
              setConvs((list) => list.filter((c) => c.id !== id))
              void removeConversation(ws, id).catch(() => showToast('지우지 못했어요 — 잠시 뒤 다시.'))
              // 지금 보던 대화를 지우면 새 대화로 — 목록은 그대로 열어 둔다
              if (id === activeId) startNew(false)
            }}
            onClose={() => setListOpen(false)}
            onPin={(id, pinned) => {
              const c = convsRef.current.find((x) => x.id === id)
              if (!c) return
              // 고정은 날짜를 바꾸지 않는다(대화가 '오늘' 로 올라가지 않게)
              putConv({ ...c, pinned })
              showToast(pinned ? '맨 위에 고정했어요' : '고정을 풀었어요')
            }}
          />
        </aside>
      ) : null}

      <section aria-label="AI 비서 대화" className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-1.5 border-b border-slate-200 px-2 py-2 sm:px-3">
          <button type="button" onClick={toggleList} aria-label="대화 목록" aria-expanded={listShown} className="tap rounded-full p-2 text-slate-700 hover:bg-slate-100" data-testid="as-list-toggle" data-guide="fn-assistant-list">
            <ListIcon aria-hidden="true" className="size-5" />
          </button>
          {renaming ? (
            <input
              autoFocus
              defaultValue={active.title}
              maxLength={80}
              aria-label="대화 이름"
              onBlur={(e) => finishRename(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  finishRename(e.currentTarget.value)
                } else if (e.key === 'Escape') setRenaming(false)
              }}
              className="t-card min-w-0 flex-1 rounded-(--radius-control) border border-slate-300 bg-white px-2 py-1 text-slate-900"
              data-testid="as-title-input"
            />
          ) : (
            <p className="t-card min-w-0 flex-1 truncate text-slate-900" data-testid="as-title">
              {active.messages.length && !blocked ? (
                <button type="button" onClick={() => setRenaming(true)} title="눌러서 이름 바꾸기" className="tap max-w-full truncate rounded px-1 text-left hover:bg-slate-100" data-testid="as-rename" data-guide="fn-assistant-rename">
                  {active.title}
                </button>
              ) : active.messages.length ? (
                active.title
              ) : (
                'AI 비서'
              )}
            </p>
          )}
          {active.messages.length ? (
            <button
              type="button"
              onClick={() => downloadText(docFileName(active.title), conversationMarkdown(active, clientName(active.clientId)))}
              aria-label="대화 내려받기"
              title="대화 내려받기(.md)"
              className="tap hidden rounded-full p-2 text-slate-700 hover:bg-slate-100 sm:inline-flex"
              data-testid="as-export"
              data-guide="fn-assistant-export"
            >
              <Download aria-hidden="true" className="size-5" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setPanel((p) => (p?.kind === 'memory' ? null : { kind: 'memory' }))}
            className="tap t-sub inline-flex min-h-10 items-center gap-1 rounded-full px-2.5 font-semibold text-slate-700 hover:bg-slate-100"
            aria-pressed={panel?.kind === 'memory'}
            data-testid="as-mem-toggle"
            data-guide="fn-assistant-memory"
          >
            <Brain aria-hidden="true" className="size-4 text-violet-600" />
            기억 {memories.length}
          </button>
          {activities.length ? (
            <button
              type="button"
              onClick={() => setPanel((p) => (p?.kind === 'activity' || p?.kind === 'activityDoc' ? null : { kind: 'activity' }))}
              className="tap t-sub inline-flex min-h-10 items-center gap-1 rounded-full px-2.5 font-semibold text-slate-700 hover:bg-slate-100"
              aria-pressed={panel?.kind === 'activity'}
              aria-label={`화면에서 한 일 ${activities.length}개`}
              data-testid="as-act-toggle"
              data-guide="fn-assistant-activity"
            >
              <History aria-hidden="true" className="size-4 text-violet-600" />
              한 일 {activities.length}
            </button>
          ) : null}
          <button type="button" onClick={() => startNew()} aria-label="새 대화" className="tap rounded-full p-2 text-slate-700 hover:bg-slate-100" data-testid="as-new" data-guide="fn-assistant-new">
            <MessageSquarePlus aria-hidden="true" className="size-5" />
          </button>
        </header>

        <div ref={scrollRef} className={`min-h-0 flex-1 overflow-y-auto ${CHAT_TINT}`} data-testid="as-thread">
          {empty ? (
            <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center gap-3 px-4 text-center" data-testid="as-empty">
              <p className="t-page text-slate-900">무엇을 도와드릴까요?</p>
              <p className="t-sub break-keep text-slate-600">{viewing ? '팀장 화면 보기에서는 쉬어요 — 내 화면에서 써 주세요.' : blocked ? '이 계정은 AI 를 쓸 수 없어요.' : '기억하고 · 업체 자료를 보고 · 이어서 답해요'}</p>
              {brief.length ? (
                <div className="mt-1 flex w-full max-w-md flex-col gap-1.5" data-testid="as-brief">
                  <p className="t-meta text-left font-semibold text-slate-500">오늘 먼저</p>
                  {brief.map((b) => (
                    <button
                      key={b.key}
                      type="button"
                      onClick={() => runBrief(b)}
                      className="tap t-body flex min-h-11 w-full items-center gap-2 rounded-(--radius-control) border border-slate-200 bg-white px-3 text-left text-slate-900 hover:bg-slate-50"
                      data-testid="as-brief-chip"
                      data-kind={b.key}
                      data-guide="fn-assistant-brief"
                    >
                      {b.key === 'goal' ? <Flag aria-hidden="true" className={`size-4 shrink-0 ${/다 됐어요/.test(b.label) ? 'text-brand-700' : 'text-slate-500'}`} /> : b.key === 'todo' ? <ListTodo aria-hidden="true" className={`size-4 shrink-0 ${b.label.startsWith('늦은') ? 'text-red-600' : 'text-slate-500'}`} /> : b.key === 'act' ? <History aria-hidden="true" className="size-4 shrink-0 text-violet-600" /> : <MessageSquareText aria-hidden="true" className="size-4 shrink-0 text-slate-500" />}
                      {/* D-727 할 일 줄은 '· 보낼 안내 n' 까지 길어질 수 있어 두 줄까지(숫자가 잘리지 않게) */}
                      <span className={`min-w-0 flex-1 ${b.key === 'todo' ? 'line-clamp-2 break-keep py-1.5' : 'truncate'}`}>{b.label}</span>
                      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
                    </button>
                  ))}
                </div>
              ) : null}
              {!blocked && (
                <div className="mt-1 flex flex-wrap justify-center gap-1.5">
                  {suggest.map((s) => (
                    <button key={s} type="button" onClick={() => void send(s, [])} className="tap t-sub min-h-10 rounded-full border border-slate-200 bg-white px-3 text-slate-800 hover:bg-slate-50" data-testid="as-suggest">
                      {s}
                    </button>
                  ))}
                </div>
              )}
              {loadError ? <p className="t-sub text-red-700">{loadError}</p> : null}
            </div>
          ) : (
            <div className="mx-auto flex max-w-3xl flex-col gap-4 px-3 py-4 sm:px-5">
              {active.messages.map((m, i) =>
                m.role === 'user' ? (
                  <UserMessage key={m.id} m={m} onEdit={m.id === lastUserId && !busy && !blocked ? () => editLast(m.id) : undefined} />
                ) : (
                  <AssistantMessage
                    key={m.id}
                    m={m}
                    memories={memories}
                    last={m.id === lastBot?.id && !busy}
                    act={act}
                    sentNote={m.note}
                    // D-901 여러 걸음 — 아직 안 한 걸음만(그 답 뒤에 한 말로 센다 · 다른 이야기로 넘어갔으면 0)
                    steps={m.doSteps?.length && !m.old && !busy ? stepsLeft(m.doSteps, m.doDone ?? [], active.messages.slice(i + 1).filter((x) => x.role === 'user' && !x.old).map((x) => x.text), (t) => confirmSay(t) !== null) : undefined}
                  />
                ),
              )}
              {busy && busy.convId === active.id && busy.preview ? (
                // D-740 답이 흐른다 — 쓰는 동안 본문을 그대로(끝나면 문서 카드 · 기억 · 할 일이 붙은 답으로 바뀜)
                <BotRow name="AI 비서" testId="as-busy">
                  <BotBubble first wide>
                    <MiniMarkdown text={busy.preview} testId="as-stream" />
                  </BotBubble>
                  <p className="t-meta flex items-center gap-1.5 text-slate-600" role="status">
                    <Loader2 aria-hidden="true" className="size-3.5 animate-spin text-violet-600" />
                    쓰는 중 · {elapsed}초
                    <button type="button" onClick={() => busy.abort.abort()} className="tap ml-1 inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50" data-testid="as-stop">
                      <Square aria-hidden="true" className="size-3" />
                      멈추기
                    </button>
                  </p>
                </BotRow>
              ) : busy && busy.convId === active.id ? (
                <BotRow name="AI 비서" testId="as-busy">
                  <BotBubble first>
                    <ul className="t-sub flex flex-col gap-1 text-slate-700" role="status" data-testid="as-steps">
                      <li>✓ 질문 읽기{busy.sent?.clients.length ? ` · 업체 ${busy.sent.clients.map((c) => c.name).join(' · ')}` : ''}</li>
                      {busy.sent ? (
                        <li>✓ 기억 {busy.sent.memories}개 · 앞선 대화 {busy.sent.priorTurns}개 · 할 일 {busy.sent.todos}개{busy.sent.attachments ? ` · 첨부 ${busy.sent.attachments}개` : ''}{busy.sent.activities ? ` · 화면에서 한 일 ${busy.sent.activities}개` : ''}{busy.sent.notices ? ` · 보낼 안내 ${busy.sent.notices}건` : ''}{busy.sent.week ? ` · 그 주 기록 ${busy.sent.week}건` : ''}{busy.sent.overview ? ` · ${overviewLabel(busy.sent.overview)}` : ''} 같이 보냄</li>
                      ) : null}
                      <li className="flex items-center gap-1.5">
                        <Loader2 aria-hidden="true" className="size-4 animate-spin text-violet-600" />
                        답 쓰는 중 · {elapsed}초
                      </li>
                    </ul>
                    <button type="button" onClick={() => busy.abort.abort()} className="tap t-meta mt-2 inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50" data-testid="as-stop">
                      <Square aria-hidden="true" className="size-3" />
                      멈추기
                    </button>
                  </BotBubble>
                </BotRow>
              ) : null}
            </div>
          )}
        </div>

        {todo.cmd ? (
          // D-761 'AI 비서야, 일정에 … 넣어 줘' — 오늘 대화창과 같은 '이렇게 넣을게요' 판
          <div className="max-h-[55%] shrink-0 overflow-y-auto border-t border-slate-200 px-3 pb-3" data-testid="as-todo-cmd">
            <TodoCommandCard
              q={todo.cmd.q}
              hideQ
              items={todo.cmd.items}
              today={today}
              savedCount={todo.cmd.saved.length}
              part={todo.cmd.part}
              busy={todo.cmd.busy}
              clientName={clientName}
              onChange={todo.setItems}
              onSave={() => void todo.save()}
              onCancel={todo.close}
              onUndo={() => void todo.undo()}
              onOpenCalendar={() => navigate('/ops/calendar')}
              canAppt={(it) => todo.canAppt(it, clients.find((c) => c.id === it.clientId))}
              apptKept={(it) => todo.apptKept(it, clients.find((c) => c.id === it.clientId))}
              onAppt={(key) => {
                delete lastSay.current[active.id]
                void todo.toAppt(key)
              }}
              moved={todo.cmd.moved}
            />
          </div>
        ) : null}
        {quick.state ? (
          // D-769 말로 쓰기 결과 — 오늘 대화창과 같은 한 장
          <div className="max-h-[55%] shrink-0 overflow-y-auto border-t border-slate-200 px-3 pt-3 pb-3" data-testid="as-quick" data-busy={quick.state.busy ? '1' : '0'}>
            <div className="mx-auto flex w-full max-w-3xl flex-col gap-2">
              {quick.state.result ? <CommandResultCard result={quick.state.result} testId="home-quick-card" onAction={quick.state.undo ? undefined : quick.act} onUndo={quick.state.undo ? quick.undo : undefined} onClose={quick.close} busy={quick.state.busy} /> : <p className="t-sub px-2 text-slate-500">하는 중…</p>}
            </div>
          </div>
        ) : null}
        {clientAct.state ? (
          // D-771 수금 확인 · D-775 영업 단계 · D-776 업체 정보 — 오늘 대화창과 같은 한 장(한 번 누르기 · 되돌리기)
          <div className="max-h-[55%] shrink-0 overflow-y-auto border-t border-slate-200 px-3 pt-3 pb-3" data-testid="as-act" data-busy={clientAct.state.busy ? '1' : '0'}>
            <div className="mx-auto flex w-full max-w-3xl flex-col gap-2">
              {clientAct.state.result ? (
                <CommandResultCard result={clientAct.state.result} testId="home-act-card" onAction={clientAct.state.undo ? undefined : clientAct.act} onUndo={clientAct.state.undo ? clientAct.undo : undefined} onClose={clientAct.close} busy={clientAct.state.busy} />
              ) : (
                <p className="t-sub px-2 text-slate-500">하는 중…</p>
              )}
            </div>
          </div>
        ) : null}
        {todoEdit.state ? (
          // D-764 'AI 비서야, ○○ 끝났어' — 오늘 대화창과 같은 결과 판
          <div className="max-h-[55%] shrink-0 overflow-y-auto border-t border-slate-200 px-3 pb-3" data-testid="as-todo-edit">
            <TodoEditCard
              state={todoEdit.state}
              hideQ
              today={today}
              clientName={clientName}
              onPick={todoEdit.pick}
              onUndo={todoEdit.undo}
              onClose={todoEdit.close}
              onOpenCalendar={() => navigate('/ops/calendar')}
            />
          </div>
        ) : null}
        <form
          data-job-anchor
          className="border-t border-slate-200 bg-white px-2 py-2 sm:px-3"
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          {editingId ? (
            <p className="t-meta mb-1.5 flex items-center gap-1.5 text-slate-600" data-testid="as-editing">
              <span className="min-w-0 flex-1">고친 물음으로 다시 물어요 — 그 뒤 대화는 바뀌어요</span>
              <button
                type="button"
                onClick={() => {
                  setEditingId(null)
                  setText('')
                  setFiles([])
                }}
                className="tap inline-flex min-h-9 items-center rounded-full px-2 font-semibold text-slate-700 hover:bg-slate-100"
                data-testid="as-edit-cancel"
              >
                취소
              </button>
            </p>
          ) : null}
          {pendingAudio ? (
            <div className="mb-1.5 flex flex-wrap items-center gap-1.5 rounded-(--radius-control) border border-slate-200 bg-white px-2.5 py-1.5" data-testid="as-audio-confirm">
              <Mic aria-hidden="true" className="size-4 shrink-0 text-violet-600" />
              <span className="t-sub min-w-0 flex-1 break-keep text-slate-800">
                {pendingAudio.file.name}
                {pendingAudio.sec !== null ? ` · ${Math.max(1, Math.round(pendingAudio.sec / 60))}분 · AI ${audioCostOf(pendingAudio.sec).calls}번 · 약 ${audioCostOf(pendingAudio.sec).minutes}분` : ''}
              </span>
              <button type="button" onClick={() => void runHear(pendingAudio.file)} className="tap t-sub inline-flex min-h-10 items-center rounded-full bg-violet-600 px-3 font-semibold text-white hover:bg-violet-700" data-testid="as-audio-go">
                받아 적기
              </button>
              <button type="button" onClick={() => setPendingAudio(null)} className="tap t-sub inline-flex min-h-10 items-center rounded-full px-2.5 font-semibold text-slate-600 hover:bg-slate-100" data-testid="as-audio-cancel">
                취소
              </button>
            </div>
          ) : null}
          {hearing ? (
            <div className="t-meta mb-1.5 flex items-center gap-1.5 text-slate-600" role="status" data-testid="as-hearing">
              <Loader2 aria-hidden="true" className="size-3.5 animate-spin text-violet-600" />
              <span className="min-w-0 flex-1 truncate">
                {hearing.name} · {hearing.total ? `받아 적는 중 ${hearing.done + 1}/${hearing.total}` : '여는 중'}
              </span>
              <button type="button" onClick={() => hearAbort.current?.abort()} className="tap inline-flex min-h-9 items-center gap-1 rounded-full px-2 font-semibold text-slate-700 hover:bg-slate-100" data-testid="as-hear-stop">
                <Square aria-hidden="true" className="size-3" />
                멈추기
              </button>
            </div>
          ) : null}
          {reading ? (
            <p className="t-meta mb-1.5 flex items-center gap-1.5 text-slate-600" role="status" data-testid="as-reading">
              <Loader2 aria-hidden="true" className="size-3.5 animate-spin text-violet-600" />
              {reading.name} · {reading.label}
              {reading.ratio > 0 && reading.ratio < 1 ? ` · ${Math.round(reading.ratio * 100)}%` : ''}
            </p>
          ) : null}
          {files.length ? (
            <div className="mb-1.5 flex flex-wrap gap-1.5" data-testid="as-files">
              {files.map((f, i) => (
                <span key={i} className="t-meta inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white py-1 pr-1 pl-2.5 text-slate-700">
                  <Paperclip aria-hidden="true" className="size-3.5" />
                  {f.name} · {f.unread ? '글 못 읽음' : `${f.chars.toLocaleString('ko-KR')}자`}
                  <button type="button" aria-label={`${f.name} 빼기`} onClick={() => setFiles((cur) => cur.filter((_, j) => j !== i))} className="tap rounded-full p-1 hover:bg-slate-100">
                    <X aria-hidden="true" className="size-3.5" />
                  </button>
                </span>
              ))}
            </div>
          ) : null}
          <div className="flex items-end gap-1.5">
            {listening ? (
              <button type="button" onClick={cancelMic} aria-label="받아 적기 취소" className="tap inline-flex size-11 shrink-0 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100" data-testid="as-mic-cancel">
                <X aria-hidden="true" className="size-5" />
              </button>
            ) : null}
            <textarea
              ref={inputRef}
              value={liveText}
              readOnly={listening}
              onChange={(e) => {
                if (!listening) setText(e.target.value)
              }}
              onKeyDown={onKey}
              // D-724 파일 · 캡처 사진을 붙여 넣으면(Ctrl V) 첨부로 — 글만 붙여 넣으면 예전처럼 글
              onPaste={(e) => {
                if (blocked) return
                // 카톡 대화는 붙여 넣는 순간 골라 적는 창으로(대화 · 주소에 남기지 않는다)
                const talk = listening ? '' : pastedTalk(e)
                const plan = talk ? planCommand(text.trim() ? `${text.trim()}\n${talk}` : talk, { today, clients, aliases: homeAliases(), focusClientId: active?.clientId || undefined }) : null
                if (plan?.kind === 'kakao' && kakao.open(plan.text, plan.clientId)) {
                  e.preventDefault()
                  setText('')
                  return
                }
                if (!e.clipboardData.files.length) return
                e.preventDefault()
                void addFiles(e.clipboardData.files)
              }}
              rows={1}
              disabled={blocked}
              placeholder={blocked ? 'AI 를 쓸 수 없는 계정이에요' : listening ? '말씀하세요 — 예: 오늘 콘텐츠 3개 뽑아 줘' : '물어보거나 시켜 보세요 — 말로 해도 돼요'}
              aria-label="AI 비서에게 말하기"
              className="t-body max-h-40 min-h-11 min-w-0 flex-1 resize-none rounded-(--radius-control) border border-slate-200 px-3 py-2.5 text-slate-900 [field-sizing:content]"
              data-testid="as-input"
            />
            {dict.supported && !blocked ? (
              <button type="button" onClick={listening ? () => dict.stop('user') : startMic} aria-label={listening ? '받아 적기 끝' : '말로 시키기'} aria-pressed={listening} className={`tap inline-flex size-11 shrink-0 items-center justify-center rounded-full ${listening ? 'bg-slate-900 text-white hover:bg-slate-700' : 'text-slate-600 hover:bg-slate-100'}`} data-testid="as-mic" data-listening={listening ? '1' : '0'} data-guide="fn-assistant-voice">
                {listening ? <Check aria-hidden="true" className="size-5" /> : <Mic aria-hidden="true" className="size-5" />}
              </button>
            ) : null}
            {busy ? (
              <button type="button" onClick={() => busy.abort.abort()} aria-label="멈추기" className="tap inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-50">
                <Square aria-hidden="true" className="size-4" />
              </button>
            ) : (
              <button type="submit" disabled={blocked || !!hearing || !!reading || (!liveText.trim() && !files.length)} aria-label="보내기" className="tap inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-40" data-testid="as-send">
                <SendHorizontal aria-hidden="true" className="size-5" />
              </button>
            )}
          </div>
          {listening ? <DictationBar speaking={dict.speaking} elapsedMs={dict.elapsedMs} idleLeftMs={dict.idleLeftMs} prefix="as" /> : null}
          <div className="relative mt-1.5 flex flex-wrap items-center gap-1">
            <button type="button" onClick={() => fileRef.current?.click()} disabled={blocked} className="tap t-meta inline-flex min-h-9 items-center gap-1 rounded-full px-2.5 font-semibold text-slate-600 hover:bg-slate-100" data-testid="as-attach" data-guide="fn-assistant-attach">
              <Paperclip aria-hidden="true" className="size-4" />
              파일 넣기
            </button>
            <input ref={fileRef} type="file" accept={ATTACH_ACCEPT} multiple className="hidden" onChange={(e) => void addFiles(e.target.files)} data-testid="as-file-input" />
            <button type="button" onClick={() => setPickOpen((v) => !v)} aria-expanded={pickOpen} className="tap t-meta inline-flex min-h-9 max-w-[60%] items-center gap-1 rounded-full px-2.5 font-semibold text-slate-600 hover:bg-slate-100" data-testid="as-client" data-guide="fn-assistant-client">
              <Building2 aria-hidden="true" className="size-4 shrink-0" />
              <span className="truncate">{active.clientId && clientName(active.clientId) ? clientName(active.clientId) : '업체 묶기'}</span>
            </button>
            {/* D-726 Claude 처럼 입력칸 밑에서 모델 고르기 — 다른 AI 단추와 같은 선택(자동이 기본 · 팀장 · 고객은 가장 싼 모델 그대로) */}
            {!blocked ? <ModelPicker popover up compact className="ml-auto" testId="as-model" /> : null}
            {pickOpen ? (
              <div className="absolute bottom-full left-0 z-20 mb-1 w-72 max-w-[85vw] rounded-(--radius-panel) border border-slate-200 bg-white p-2 shadow-lg" data-testid="as-client-pick">
                <input value={pickQ} onChange={(e) => setPickQ(e.target.value)} placeholder="업체 이름" autoFocus className="t-body min-h-10 w-full rounded-(--radius-control) border border-slate-200 px-3" aria-label="업체 찾기" />
                <ul className="mt-1 max-h-60 overflow-y-auto">
                  <li>
                    <button type="button" onClick={() => setClientTag('')} className="tap t-body w-full rounded-(--radius-control) px-2 py-2 text-left text-slate-700 hover:bg-slate-50">
                      업체 없이
                    </button>
                  </li>
                  {picked.map((c) => (
                    <li key={c.id}>
                      <button type="button" onClick={() => setClientTag(c.id)} className="tap t-body w-full truncate rounded-(--radius-control) px-2 py-2 text-left text-slate-900 hover:bg-slate-50" data-testid="as-client-row">
                        {c.companyName}
                      </button>
                    </li>
                  ))}
                  {!picked.length && loaded ? <li className="t-sub px-2 py-2 text-slate-500">맞는 업체가 없어요.</li> : null}
                </ul>
              </div>
            ) : null}
          </div>
        </form>
      </section>

      {panel ? (
        <aside className="absolute inset-0 z-30 bg-white lg:static lg:z-auto lg:w-[42%] lg:max-w-[560px] lg:min-w-[340px] lg:shrink-0 lg:border-l lg:border-slate-200" data-testid="as-side">
          {panel.kind === 'doc' && docItem ? (
            <DocPanel
              key={`${panel.msgId}-${panel.index}`}
              title={docItem.title}
              body={docItem.body ?? ''}
              onClose={() => setPanel(null)}
              onSave={saveDoc}
              onCopy={act.copy}
              onDownload={(name, t) => downloadText(name, t)}
              onAttach={blocked ? undefined : () => void attachDoc({ kind: 'doc' })}
              attachLabel={attaching ? '붙이는 중…' : active.clientId ? `${clientName(active.clientId) || '업체'} 기록에 붙이기` : '업체 기록에 붙이기'}
            />
          ) : panel.kind === 'activity' ? (
            <ActivityPanel list={activities} clientName={clientName} onClose={() => setPanel(null)} onOpen={(id) => setPanel({ kind: 'activityDoc', id })} />
          ) : panel.kind === 'activityDoc' && openAct ? (
            <DocPanel
              key={openAct.id}
              title={openAct.title}
              body={openAct.body}
              meta={activityMeta(openAct, clientName)}
              onClose={() => setPanel({ kind: 'activity' })}
              onCopy={act.copy}
              onDownload={(name, t) => downloadText(name, t)}
              onUse={() => startFromActivity(openAct)}
              onAttach={blocked || !openAct.clientId ? undefined : () => void attachDoc({ kind: 'act', a: openAct })}
              attachLabel={attaching ? '붙이는 중…' : `${clientName(openAct.clientId) || '업체'} 기록에 붙이기`}
            />
          ) : panel.kind === 'memory' ? (
            <MemoryPanel
              key={panel.q ?? ''}
              memories={memories}
              clientName={clientName}
              initialQuery={panel.q ?? ''}
              onClose={() => setPanel(null)}
              onAdd={(t) => {
                const m: Memory = { id: `aim_${generateId()}`, text: t.slice(0, 200), clientId: active.clientId, owner, kind: 'manual', source: null, pinned: false, createdAt: nowIso(), updatedAt: nowIso() }
                setMemories((list) => [m, ...list])
                void saveMemory(ws, m).catch(() => showToast('기억을 저장하지 못했어요 — 잠시 뒤 다시.'))
              }}
              onEdit={(id, t) => {
                const cur = memRef.current.find((m) => m.id === id)
                if (!cur) return
                const m = { ...cur, text: t.slice(0, 200), updatedAt: nowIso() }
                setMemories((list) => list.map((x) => (x.id === id ? m : x)))
                void saveMemory(ws, m).catch(() => showToast('기억을 저장하지 못했어요 — 잠시 뒤 다시.'))
              }}
              onPin={(id, pinned) => {
                const cur = memRef.current.find((m) => m.id === id)
                if (!cur) return
                const m = { ...cur, pinned, updatedAt: nowIso() }
                setMemories((list) => list.map((x) => (x.id === id ? m : x)))
                void saveMemory(ws, m).catch(() => {
                  setMemories((list) => list.map((x) => (x.id === id ? cur : x)))
                  showToast('저장하지 못했어요 — 잠시 뒤 다시 눌러 주세요')
                })
              }}
              onRemove={(id) => {
                const cur = memRef.current.find((m) => m.id === id)
                setMemories((list) => list.filter((m) => m.id !== id))
                void removeMemory(ws, id).catch(() => {
                  if (cur) setMemories((list) => (list.some((m) => m.id === id) ? list : [cur, ...list]))
                  showToast('기억을 지우지 못했어요 — 잠시 뒤 다시 눌러 주세요')
                })
              }}
              onOpenSource={(cid) => {
                if (!convsRef.current.some((c) => c.id === cid)) {
                  showToast('그 대화는 지워졌어요')
                  return
                }
                setActiveId(cid)
                setPanel(null)
              }}
            />
          ) : (
            <div className="p-4">
              <button type="button" onClick={() => setPanel(null)} className="tap t-sub rounded-full px-3 py-2 font-semibold text-slate-700 hover:bg-slate-100">
                닫기
              </button>
            </div>
          )}
        </aside>
      ) : null}
      {kakao.sheet}
      {/* D-883 붙인 파일을 서류함에 — 업체 화면과 같은 '서류 올리기' 창(읽기 · 칸 분류 · 저장 · 회사 정보 채우기) · 저장이 끝나면 vaultDone 이 대화에 적는다 */}
      {vault && vaultRecord ? (
        <Suspense fallback={null}>
          <BulkDocUploadSheet
            auto
            record={vaultRecord}
            latest={() => clientsNow.current.find((c) => c.id === vault.clientId) ?? vaultRecord}
            initialDocs={vault.docs}
            onClose={closeVault}
            onSaved={vaultDone}
          />
        </Suspense>
      ) : null}
    </div>
  )
}
