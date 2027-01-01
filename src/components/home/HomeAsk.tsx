/**
 * D-497 오늘 맨 위 대화창 — LLM 첫 화면처럼 질문 한 줄로 시작한다.
 *
 *   가운데 큰 글 '무엇을 도와드릴까요?' · 둥근 입력 줄([+] 업체 고르기 · 모델 고르기 · 말로 적기 · 보내기 ↑) · 지금 자료에 맞춘 질문 세 줄
 *   업체 이름과 함께 물으면 그 업체의 회사 · OS 모듈 판정 · 서류함 · 일정 · 받을 돈을 엮어 AI 도우미 서버 함수(/api/ai-assist)로 묻는다.
 *   AI 를 못 부르면(연결 없음 · 오류) 판정 그대로 '먼저 제안할 것 · 확인할 것 · 받아 올 서류' 를 규칙으로 정리해 같은 자리에 — AI 라고 부르지 않는다.
 *   답마다 👍 · 👎(까닭) — 다음 답의 말하기 규칙으로 쌓인다. 화면 꾸미기로 숨길 수 있다(칸 id 'ask').
 */
import { Fragment, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { isKakaoTalk, pastedTalk } from '../../services/kakaoShape'
import { AuthContext } from '../../auth/authContext'
import { useViewingPilot } from '../../auth/osAccess'
import { useBankLine, useSenderLine } from '../layout/useCurrentUser'
import { createJournalEntry } from '../../services/journalService'
import type { TodoCommandItem } from '../../services/homeAsk/todoCommand'
import { compoundParts, type CompoundPart } from '../../services/command/compound'
import { confirmSay } from '../../services/command/confirmSay'
import { followUp, rememberSaid, type LastSay } from '../../services/command/followUp'
import { planCommand, type CommandPlan } from '../../services/command/router'
import { guideResult, guideSubject } from '../../services/command/guideCommand'
import { loadGrantNotices, loadUploadWaiting, runCommand, runnable } from '../../services/command/runner'
import { startJob } from '../../services/jobs/jobBus'
import { onePrimary, type CommandResult } from '../../services/command/types'
import { CommandResultCard } from '../command/CommandResultCard'
import { listJournal } from '../../services/journalService'
import { TodoCommandCard } from './TodoCommandCard'
import { TodoEditCard } from './TodoEditCard'
import { useTodoEdit } from './useTodoEdit'
import { isQuickPlan, useQuickAct } from './useQuickAct'
import { fixTodoNames, nearClientFix } from '../../services/command/nameFix'
import { answerPaste } from '../../services/command/pasteCommand'
import { useClientAct } from './useClientAct'
import { primeSpeech, speakResult } from '../../lib/speakPref'
import { useTodoCommand } from './useTodoCommand'
import { useDictation, type DictationEnd } from '../../lib/useDictation'
import { joinSpoken } from '../../lib/dictation'
import { DictationBar } from '../chat/DictationBar'
import { requestDiagnosis } from '../../services/openDiagnosis'
import { todayLocalDate } from '../../lib/appClock'
import { addDaysLocal } from '../../services/clientOpsNextAction'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, ArrowUp, Brain, Building2, Calculator, Check, ChevronRight, Copy, FileText, FileUp, Loader2, MessageSquareText, Mic, Paperclip, Plus, ThumbsDown, ThumbsUp, Trash2, X, Play } from 'lucide-react'
import { Button } from '../ui/Button'
import { BotRow, CutLine, MeBubble, StreamBubble, TypingBubble } from '../chat/bubbles'
import { handDocsTo, handNewClientDocs } from '../../services/docHandoff'
import { docsNamed } from '../../services/command/tickRun'
import { openRequests } from '../../services/docRequests'
import { josa } from '../../lib/josa'
import { CARD_PATH, RECEIPT_PATH, handCards, handReceipts } from '../../services/cardHand'
import { fileAsk } from '../../services/assistant/vault'
import { CLAIM_NOTE, claimsAction } from '../../services/assistant/claim'
import { doSaysOf, splitSteps } from '../../services/assistant/doSay'
import { CHAT_DOC_MAX, defaultDocQuestion, labelOfDoc, type ChatDoc, type DocCompany } from '../../services/homeAsk/homeDocs'
import { ModelPicker } from '../ai/ModelPicker'
import { ChatTextSize } from '../chat/ChatTextSize'
import { useLazyScreenSearch, type ScreenSearchFn } from '../guide/useLazyScreenSearch'
import { commandSubject, openCommandTarget } from '../../services/homeAsk/homeOpen'
import { customerClosedLabel } from '../../config/moduleRegistry'
import { ClientPickerOptions } from '../ops/ClientPickerOptions'
import { useToast } from '../ui/toastContext'
import { useIsPhone } from '../../lib/useIsPhone'
import { useCustomerAudience } from '../../config/customerAudience'
import type { ClientOpsRecord } from '../../types/clientOps'
import { ASK_MAX_CHAT, type AssistBundle } from '../../services/aiAssist/context'
import { DOWN_REASONS, docRequestText, findClients, intentsOf, isDocListItem, learnAliases, type HomeIntent, type HomeSuggestion, type PlanChip, type RuleAnswer } from '../../services/homeAsk/homeAsk'
import type { TalkAnswer, TalkNumber } from '../../services/homeAsk/homeTalk'
import type { TalkNext } from '../../services/homeAsk/talkAppt'
import { TalkCard } from './TalkCard'
import { keepAskDraft, readAskDraft, readHomeAskBig, saveHomeAskBig } from './homeAskBig'
import { IdleChips } from './IdleChips'
import { SUGGEST_ICON as ICON } from './suggestIcon'
import { AskVerdictPinLazy } from '../ops/AskVerdictPin'
import { BasisLine } from '../chat/BasisLine'
import { addAliases, askHome, clearHomeTurns, docsOfTurn, homeAliases, markDocsSaved, markDoSay, markDoStepDone, markDoSteps, markTalkSaved, markTodoDone, rateTurn, restoreHomeTurns, syncHomeTurns, useHomeAsk, type HomeTurn } from '../../services/homeAsk/homeAskStore'


export interface HomeAskProps {
  clients: readonly ClientOpsRecord[]
  /** D-1069 업체 목록을 아직 읽는 중 — 보낸 말은 들고 있다가 다 읽히면 바로 답한다('업체 0곳' 이라고 먼저 답하지 않게) */
  waiting?: boolean
  suggestions: readonly HomeSuggestion[]
  canAI: boolean
  /** docs — D-498 함께 올린 서류(읽기 끝난 것 · 없으면 빈 배열) */
  prepare: (question: string, clientIds: string[], intents: HomeIntent[], docs: readonly ChatDoc[]) => Promise<{ bundle: AssistBundle; rule: RuleAnswer; docCompany?: DocCompany | null; plans?: PlanChip[]; talk?: HomeTurn['talk'] }>
  /** D-499 답에서 할 일을 넣은 뒤 — 오늘 할 일 목록을 다시 읽게 */
  onRecorded?: () => void
  /** D-1031 카톡 대화 창 */
  onKakao?: (text: string, clientId: string | null) => boolean
  /** D-502 말한 업체 사정을 업체에 기록(성공하면 true) */
  onRecordTalk?: (clientId: string, answers: readonly TalkAnswer[], numbers?: readonly TalkNumber[], next?: TalkNext) => Promise<boolean>
  /** D-829 다른 대화창(찾기 · 오른쪽 판)에서 넘어온 말 — id 가 바뀔 때마다 한 번, 여기서 적은 것과 같은 길로 */
  autoAsk?: { id: number; text: string } | null
  /** D-1053 대화창이 붙기 전에 적은 글(HomeAskGate) — 한 번만 이어받는다. send = 그때 이미 보내기를 눌렀다 */
  start?: { text: string; send: boolean; focus: boolean; pick?: HomeSuggestion | null } | null
}

/** D-1063 이만큼 지난 대화는 화면을 새로 열 때 접어 둔다 */
const STALE_MS = 3 * 60 * 60 * 1000
const NO_TURNS: HomeTurn[] = []

export function HomeAsk({ clients, suggestions, canAI, prepare, onRecorded, onRecordTalk, autoAsk, onKakao, start = null, waiting: unread = false }: HomeAskProps) {
  // D-563 외부 구독 고객 계정 — 모듈 판정을 약속하는 말을 쓰지 않는다
  const customer = useCustomerAudience()
  // D-730 AI 비서 기억 창고를 같이 쓴다(대표 · 내부 팀장 — 구독 고객 · 대표가 팀장 화면으로 볼 때는 0)
  const auth = useContext(AuthContext)
  const viewingNow = useViewingPilot()
  const memoryOn = !customer && viewingNow === null
  const { turns, busy, preview } = useHomeAsk()
  const { showToast } = useToast()
  const navigate = useNavigate()
  // D-762 끝난 순간 이 대화창을 보고 있으면 작업판에 '끝남' 줄을 남기지 않는다
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const watching = () => mounted.current && document.visibilityState === 'visible'
  const phone = useIsPhone()
  const who = `${auth?.session?.user.id ?? 'local'}|${viewingNow?.workspaceId ?? ''}`
  const [text, setText] = useState(() => readAskDraft(who))
  useEffect(() => keepAskDraft(who, text), [who, text])
  const [pinned, setPinned] = useState<string>('')
  const [menu, setMenu] = useState(false)
  const [picking, setPicking] = useState(false)
  const [showOld, setShowOld] = useState(false)
  const [openedAt] = useState(() => Date.now())
  // U2(2026-11-05 대표 승인) 평소에는 입력칸 한 줄 — 누르면(입력칸 · [+] · 말로 적기) 지금처럼 큰 글 · 안내 · 질문 세 줄까지 펼친다. 한 번 펼치면 이 화면에 있는 동안 그대로
  const [open, setOpen] = useState(false)
  // D-638 대표(2026-11-19) "홈 화면에서도 대화 한 번이면 원하는 걸 — LLM 초기 화면처럼" — 처음엔 큰 대화창(인사 · 입력칸 · 질문 한 줄).
  //   [한 줄로] 를 누르면 예전처럼 입력칸 한 줄(이 기기에 기억 · 다시 펼치면 [늘 크게]).
  const [big, setBig] = useState(readHomeAskBig)
  // D-692(토스처럼 ④) 휴대폰은 질문 예시 줄을 질문칸을 누른 뒤에 — 옆으로 밀어야 보이던 줄(오른쪽 잘림)을 첫 화면에서 뺀다. PC 는 D-638 그대로
  const [touched, setTouched] = useState(false)
  const keepBig = (on: boolean) => {
    setBig(on)
    saveHomeAskBig(on)
    if (!on) setOpen(false)
  }
  // D-638 화면 · 기능 이름을 치면 바로 가기(찾기와 같은 표 — 이 계정에 보이는 화면만)
  // D-647 화면 이름 표 · 찾기는 첫 화면 밖에서 받는다(한가할 때 · 적기 시작하면)
  const screens = useLazyScreenSearch(text.trim().length > 0)
  const jumps = useMemo(() => (screens.search && text.trim().length >= 2 ? screens.search(text, 3).filter((h) => !h.path.startsWith('/guide')) : []), [text, screens.search])
  // D-498 함께 보낼 서류(이 기기에서 읽기만 — 저장은 답 아래 단추로)
  const [docs, setDocs] = useState<ChatDoc[]>([])
  const [over, setOver] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const byId = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients])
  const live = useMemo(() => clients.filter((c) => !c.archivedAt), [clients])

  useEffect(() => {
    syncHomeTurns()
  }, [])
  // 입력 칸 높이 — 한 줄에서 네 줄까지 늘어남
  useEffect(() => {
    const el = box.current
    if (!el) return
    // 비어 있으면 한 줄(긴 안내 글이 휴대폰에서 세 줄로 칸을 키우지 않게)
    el.style.height = 'auto'
    if (text) el.style.height = `${Math.min(140, el.scrollHeight)}px`
  }, [text])
  useEffect(() => {
    if (!menu) return
    const away = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenu(false)
    }
    const esc = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && setMenu(false)
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [menu])

  /** D-498 서류 넣기 — 하나씩 읽는다(사진 · 스캔은 처음 한 번 글자 인식 준비가 걸린다) */
  const addFiles = async (list: File[]) => {
    const room = CHAT_DOC_MAX - docs.length
    const picked = list.filter((f) => f.size > 0).slice(0, Math.max(0, room))
    if (list.length > picked.length) showToast(`대화창에는 서류 ${CHAT_DOC_MAX}개까지 — 더 많으면 업체 화면 [서류 올리기] 로 넣어 주세요.`)
    if (picked.length === 0) return
    const fresh: ChatDoc[] = picked.map((file, i) => ({ id: `cd_${Date.now().toString(36)}_${i}`, file, status: 'reading', text: '', method: 'none', label: '' }))
    setDocs((cur) => [...cur, ...fresh])
    const { canExtractText, extractTextFromFile } = await import('../../services/docTextExtract')
    for (const d of fresh) {
      let text = ''
      let method: ChatDoc['method'] = 'none'
      let note = ''
      try {
        if (canExtractText(d.file)) {
          const res = await extractTextFromFile(d.file)
          text = res.text
          method = res.method
        } else note = '글자를 읽을 수 없는 파일이에요 — 파일 이름으로만 봐요'
      } catch {
        note = '글자를 읽지 못했어요 — 파일 이름으로만 봐요'
      }
      const label = await labelOfDoc(text, d.file.name).catch(() => '')
      setDocs((cur) => cur.map((x) => (x.id === d.id ? { ...x, status: 'done', text, method, label, ...(note ? { note } : {}) } : x)))
    }
  }
  const reading = docs.some((d) => d.status === 'reading')
  const readyDocs = docs.filter((d) => d.status === 'done')

  const [held, setHeld] = useState<{ said: string; clientId?: string; keepNext?: boolean; say: boolean } | null>(null)
  const send = (raw: string, forceClient?: string) => {
    if (unread) {
      if (raw.trim() || readyDocs.length) setHeld({ said: raw, clientId: forceClient, say: false })
      return
    }
    // 서류만 넣고 보내면 — 서류 종류로 묻는 말을 대신 만든다
    const q = raw.trim() || (readyDocs.length ? defaultDocQuestion(readyDocs.map((d) => d.label)) : '')
    if (!q || busy || reading) return
    const found = findClients(q, clients, homeAliases())
    const extra = forceClient || pinned
    // 이름이 잡히지 않았는데 업체를 골라 두었으면 — 질문 속 그 업체 이름 조각을 별명으로 배운다
    if (extra && found.length === 0) {
      const c = byId.get(extra)
      if (c) addAliases(learnAliases(q, c.companyName), c.id)
    }
    const ids = [...new Set([...found, ...(extra ? [extra] : [])])].slice(0, 3)
    const intents = intentsOf(q)
    const sent = readyDocs
    setText('')
    setDocs([])
    // D-762 작업판 — 오늘 대화창 물음도 '돌아가는 일' 로(다른 화면에 가도 진행 · 끝남이 보인다)
    const job = startJob({ label: `오늘 대화 · ${q.length > 18 ? `${q.slice(0, 18)}…` : q}`, source: 'home', path: '/', seenIf: watching })
    askHome({ question: q, clientIds: ids, canAI, docs: sent, memory: memoryOn ? { ws: auth?.currentWorkspaceId ?? null, owner: auth?.session?.user.id ?? 'local' } : null, prepare: () => prepare(q, ids, intents, sent) }).then(
      () => job.done(),
      () => job.fail(),
    )
  }
  /** D-638 '○○ 열어 줘' 처럼 화면을 여는 말이면 묻지 않고 그 화면으로(AI 0 · 맞는 화면이 분명할 때만) */
  const go = async (raw: string): Promise<boolean> => {
    // 아직 못 받았으면 지금 받는다(보통은 이미 받아 둠 — 받지 못하면 열기 말 없이 그냥 묻기로)
    const search: ScreenSearchFn | null = screens.search ?? (await screens.ensure().catch(() => null))
    if (!search) return false
    // D-790 화면 쓰는 법을 묻는 말('일정 화면은 뭐 하는 곳이야') — 메뉴 안내 글 한 장(이 계정에 보이는 화면만 · 맞는 화면이 없으면 보통 물음으로)
    const subject = guideSubject(raw)
    if (subject && findClients(raw, clients, homeAliases()).length === 0) {
      const hit = search(subject, 3).find((h) => h.kind === 'screen' && !h.path.startsWith('/guide') && !h.key.startsWith('extra:'))
      if (hit) {
        const { menuGuide } = await import('../../content/menuGuide')
        const result = guideResult(hit, menuGuide(hit.key, { label: hit.label, basic: customer }))
        setText('')
        setOpen(true)
        setRuns((cur) => [...cur.slice(-3), { id: `run_${Date.now().toString(36)}`, q: raw.trim(), result }])
        speakResult(result.title)
        return true
      }
    }
    const target = openCommandTarget(raw, (q) => search(q, 3).filter((h) => !h.path.startsWith('/guide?')))
    if (!target) {
      // D-819 고객 계정 — 메뉴에 없는(이 계정에 닫힌) 화면을 열어 달라는 말이면 엉뚱한 AI 답 대신 '아직 열려 있지 않아요' 한 장
      const subject = customer && findClients(raw, clients, homeAliases()).length === 0 ? commandSubject(raw) : null
      const closed = subject ? customerClosedLabel(subject) : null
      if (!closed) return false
      setText('')
      setOpen(true)
      quick.run(raw, { kind: 'account', ask: { kind: 'closed', heard: `${closed} 열기`, label: closed } })
      return true
    }
    setText('')
    navigate(target.path)
    showToast(`${target.label} 화면을 열었어요`)
    return true
  }
  // D-760 '일정 · 할 일에 … 넣어 줘' — AI 에 묻지 않고 '이렇게 넣을게요' 판(규칙으로 나눔 → [넣기] 한 번 · 오늘 대화창 · AI 비서 같은 길)
  const todo = useTodoCommand(onRecorded)
  const cmd = todo.cmd
  // D-764 '○○ 끝났어' · '○○ 내일로 미뤄 줘' — 남은 할 일에서 찾아 바로 바꾸고 [되돌리기] · 흔한 말인데 맞는 할 일이 없으면 보통 물음으로
  const todoEdit = useTodoEdit({
    load: () => listJournal(auth?.currentWorkspaceId ?? null),
    clientName: (id) => byId.get(id)?.companyName ?? '',
    onRecorded,
    onMiss: (q) => void go(q).then((opened) => (opened ? undefined : send(q))),
  })
  // D-769 말로 쓰기 — 메모 · 비용/매출 적기 · 방금 거 취소 · 설정 말(바로 하고 결과 한 장에 [되돌리기])
  const quick = useQuickAct({ clientName: (id) => byId.get(id)?.companyName ?? '', onRecorded, hasClients: () => clients.length > 0, records: () => clients, rerun: (t) => submitRef.current(t) })
  // D-771 말로 수금 확인 — '○○ 잔금 받았어'(한 번 누르기) · '○○ 계약금 입금 처리해 줘'(바로 · 되돌리기) · D-775 영업 단계 · D-776 업체 정보 고치기. 저장 소식은 오늘 화면이 스스로 받는다(useClientSaveNews)
  const senderLine = useSenderLine()
  const bankLine = useBankLine()
  const clientAct = useClientAct({
    records: () => clients,
    onJournal: () => onRecorded?.(),
    // D-797 [보냈어요] — 보낼 안내 판과 같은 작업공간 · 같은 사람(대표가 팀장 화면을 볼 때는 보낸 글을 적지 않는다) · 같은 보내는 사람 줄
    workspaceId: () => auth?.currentWorkspaceId ?? null,
    logOwner: () => (viewingNow ? '' : (auth?.session?.user.id ?? 'local')),
    sender: () => senderLine,
    bank: () => bankLine,
    basic: () => customer,
    onGo: (path, toast) => {
      navigate(path)
      showToast(toast)
    },
  })
  const todoOf = (raw: string, items: readonly TodoCommandItem[], confirm = false, keep = false): boolean => {
    if (!keep) {
      todoEdit.close()
      quick.fold()
      clientAct.fold()
    }
    // D-920 업체가 안 붙은 줄에 한 글자 틀린 업체 이름('다음 에너지')이 있으면 고친 줄로 · 판에서 한 번 누르게
    const named = fixTodoNames(items, clients, homeAliases())
    todo.start(raw, named.items, pinned, confirm || named.fixed)
    setText('')
    setOpen(true)
    return true
  }
  // D-761 말 한 마디로 일 시키기 — 급여 계산 · 콘텐츠 뽑기 · 일정 묻기는 모듈이 바로 결과(AI 0) · 업체 · 계산기 · 절세 설계는 그 화면으로
  const [runs, setRuns] = useState<{ id: string; q: string; result: CommandResult | null; failed?: boolean }[]>([])
  /** D-768 돈 한 장 — 매출 · 비용 화면이 쓰는 자료(물을 때만 읽는다) */
  const loadMoney = async () => {
    const f = await import('../../services/finance/financeStore')
    const wsId = auth?.currentWorkspaceId ?? null
    const [subscriptions, expenses, settings, incomes] = await Promise.all([f.listSubscriptions(wsId), f.listExpenses(wsId), f.loadSettings(wsId), f.listIncomes(wsId)])
    return { subscriptions, expenses, settings, incomes }
  }
  // D-780 [+] 로 업체를 골라 두었으면 이름을 말하지 않아도 그 업체 일로('전화번호 뭐야' · '잔금 받았어')
  const planCtxNow = () => ({ today: todayLocalDate(), clients, aliases: homeAliases(), basic: customer, focusClientId: pinned || undefined })
  /** keep — D-831 이어 말한 뒤 마디: 앞 마디가 띄운 판을 접지 않는다(같이 보이게) */
  /** confirm — D-903 가리키는 말로 이어받은 쓰는 일: 바로 하지 않고 한 번 누르게 */
  const command = (raw: string, keep = false, confirm = false): boolean => {
    if (docs.length > 0 && !isKakaoTalk(raw)) return false
    const planCtx = { ...planCtxNow(), ...(confirm ? { confirm: true } : {}) }
    const foldOthers = (...fs: (() => void)[]) => {
      if (!keep) for (const f of fs) f()
    }
    let plan = planCommand(raw, planCtx)
    if (plan?.kind === 'client-edit' && plan.cmd.fund?.do === 'submitted' && !clientAct.fundWaits(plan.cmd)) plan = planCommand(raw, { ...planCtx, skip: ['client-edit'] })
    // D-797 · D-798 '○○ 안내 보냈어' · '○○ 사업자등록증 받았어' — 맞는 안내 · 서류가 없으면 가로채지 않고 그 말의 다음 뜻(할 일 끝내기 · 보통 물음)으로
    if (plan?.kind === 'sent-tick' || plan?.kind === 'doc-tick') {
      const took = plan.kind === 'sent-tick' ? clientAct.runSent(raw, plan.cmd) : clientAct.runDoc(raw, plan.cmd)
      if (took) {
        foldOthers(todo.fold, todoEdit.fold, quick.fold)
        setText('')
        setOpen(true)
        return true
      }
      plan = planCommand(raw, { ...planCtx, skip: ['sent-tick', 'doc-tick'] })
    }
    // D-891 '○○ 벤처확인서 유효기간 2029년 12월 9일로 적어 줘' — 서류함 그 칸의 날짜(전에는 엉뚱한 날의 할 일이 생겼다)
    if (plan?.kind === 'doc-date') {
      if (clientAct.runDate(raw, plan.cmd)) {
        foldOthers(todo.fold, todoEdit.fold, quick.fold)
        setText('')
        setOpen(true)
        return true
      }
      plan = planCommand(raw, { ...planCtx, skip: ['doc-date'] })
    }
    if (!plan) return false
    // D-1031 붙여 넣은 카톡 대화 · '카톡 대화 정리해 줘' — 약속 · 받을 서류 · 할 일을 골라 적는 창으로(AI 로 보내지 않는다)
    if (plan.kind === 'kakao') {
      if (onKakao?.(plan.text, plan.clientId)) setText('')
      return true
    }
    // D-917 '이거 할 일로 넣어 줘 · 방금 답 한솔테크 기록에 남겨 줘' — 바로 앞 답(AI · 규칙 정리)을 붙여 넣은 글처럼(같은 판 · 한 번 누르게)
    if (plan.kind === 'answer-ref') {
      const last = [...turns].reverse().find((t) => t.status !== 'pending' && t.answer)
      const got = last?.answer ? answerPaste(last.answer, plan.ref, todayLocalDate(), clients, homeAliases(), pinned || last.clientIds[0] || null) : null
      setText('')
      if (!got) {
        showToast(last ? (plan.ref.want === 'note' ? '어느 업체 기록에 남길지 몰라요 — 업체 이름을 같이 말해 주세요' : '방금 답에서 할 일 줄을 찾지 못했어요 — 넣을 줄을 붙여 넣어 주세요') : '넣을 답이 아직 없어요 — 먼저 물어보거나 글을 붙여 넣어 주세요')
        return true
      }
      plan = { kind: 'paste', cmd: got }
    }
    // D-910 붙여 넣은 여러 줄 글 — 할 일은 넣을 할 일 판(한 번 누르게) · 업체 기록은 기록 판(한 번 누르게) · 둘 다면 둘 다
    if (plan.kind === 'paste') {
      const p = plan.cmd
      if (p.items.length) todoOf(raw, p.items, true, keep)
      else foldOthers(todo.fold, todoEdit.fold, clientAct.fold)
      if (p.note) quick.run(raw, { kind: 'paste-note', cmd: p.note })
      else if (p.items.length) quick.fold()
      setText('')
      setOpen(true)
      return true
    }
    if (plan.kind === 'todo') return todoOf(raw, plan.items, plan.ask === true, keep)
    if (plan.kind === 'fee' || plan.kind === 'stage' || plan.kind === 'client-edit') {
      // 받았다는 말인데 안 받은 돈이 없으면 가로채지 않는다(보통 물음으로) · D-775 영업 단계 · D-776 업체 정보도 같은 판
      const took = plan.kind === 'fee' ? clientAct.runFee(raw, plan.cmd) : plan.kind === 'stage' ? clientAct.runStage(raw, plan.cmd) : clientAct.runEdit(raw, plan.cmd)
      if (!took) return false
      foldOthers(todo.fold, todoEdit.fold, quick.fold)
      setText('')
      setOpen(true)
      return true
    }
    if (isQuickPlan(plan)) {
      foldOthers(todo.fold, todoEdit.fold, clientAct.fold)
      setText('')
      // D-802 화면 손짓(뒤로 · 맨 위로 …)은 보여 줄 판이 없다 — 대화 칸을 펼치지 않는다
      if (plan.kind !== 'nav') setOpen(true)
      quick.run(raw, plan)
      return true
    }
    if (plan.kind === 'todo-edit') {
      foldOthers(todo.fold, quick.fold, clientAct.fold)
      setText('')
      setOpen(true)
      todoEdit.start(raw, plan.cmd)
      return true
    }
    if (plan.kind === 'open') {
      setText('')
      navigate(plan.path)
      showToast(plan.toast ?? `${plan.label} 화면을 열었어요`)
      return true
    }
    if (!runnable(plan)) return false
    // D-767 업체 판정 · 서류 물음은 이 대화창이 원래 하던 답(판정 줄 · 받아 올 서류 · 상황 예시)으로 — 전화 · 대표 · 약속 · 받을 돈 같은 한 줄만 바로 카드로
    // D-822 구독 고객 계정은 서류 물음도 바로 한 장으로(판정 줄이 없는 계정 — AI 양을 쓰지 않고 서류함과 같은 숫자를 바로)
    // D-885 서류 이름을 말해 물은 말('○○ 사업자등록증 있어 · 재무제표 받았어?')은 바로 한 장으로 — 그 서류를 받았는지 · 발급일 · 유효기간(서류함 그대로)
    const namesDoc = plan.kind === 'client' && plan.ask.kind === 'info' && !!plan.ask.said && (() => {
      const rec = byId.get(plan.ask.clientId)
      return !!rec && docsNamed(plan.ask.said ?? '', rec).length > 0
    })()
    // D-1063 고객에게 부탁해 둔 서류가 있는 업체에 '서류 뭐 남았어' 라고 물으면 그 요청 그대로 — 대화로 넘기면 판정에 모자란 다른 서류를 답해, 부탁한 적 없는 서류를 고객에게 말하게 했다
    const askedDocs = plan.kind === 'client' && plan.ask.kind === 'info' && (() => {
      const rec = byId.get(plan.ask.clientId)
      return !!rec && openRequests(rec).length > 0
    })()
    if (plan.kind === 'client' && (plan.ask.kind === 'verdict' || (!customer && plan.ask.kind === 'info' && plan.ask.fields.every((f) => f === 'docs') && !namesDoc && !askedDocs))) return false
    // 같은 순간에 두 장이 생겨도(D-831 이어 말한 두 물음) 번호가 겹치지 않게
    const id = `run_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
    const q = raw.trim()
    // D-825 결과 한 장으로 답하는 말도 '다른 말' 이다 — 앞에 떠 있던 판(넣을 할 일 · 한 번 누르는 판)은 접는다(넣은 것은 그대로 · 예전에는 묻는 말이 AI 로 갈 때만 접혔다)
    foldOthers(todo.fold, todoEdit.fold, quick.fold, clientAct.fold)
    setText('')
    setOpen(true)
    setRuns((cur) => [...cur.slice(-3), { id, q, result: null }])
    void runCommand(plan, { workspaceId: auth?.currentWorkspaceId ?? null, today: todayLocalDate(), clients, records: clients, loadMoney, loadGrants: () => loadGrantNotices(auth?.currentWorkspaceId ?? null), loadUploads: () => loadUploadWaiting(auth?.currentWorkspaceId ?? null), sender: senderLine, bank: bankLine, loadJournal: () => listJournal(auth?.currentWorkspaceId ?? null), blind: viewingNow !== null, source: 'home', path: '/', seenIf: watching, ...(memoryOn ? { loadMemories: () => import('../../services/assistant/store').then((m) => m.loadMemories(auth?.currentWorkspaceId ?? null, auth?.session?.user.id ?? 'local')) } : {}) })
      .then((result) => {
        setRuns((cur) => cur.map((r) => (r.id === id ? { ...r, result } : r)))
        // D-770 켜 두었으면 결과 한 줄을 소리로
        if (result) speakResult(result.title)
      })
      .catch(() => setRuns((cur) => cur.map((r) => (r.id === id ? { ...r, failed: true } : r))))
    return true
  }
  /** 결과를 AI 비서 새 대화로(물음 · 결과 그대로 — AI 다시 안 부름) */
  const continueRun = (q: string, result: CommandResult) => {
    try {
      sessionStorage.setItem('axmvp.assistant.seed', JSON.stringify({ q, a: [result.title, '', result.aiText].join('\n'), clientId: pinned || '', at: Date.now() }))
    } catch {
      showToast('이 브라우저에서는 넘길 수 없어요 — 결과를 복사해 AI 비서에 붙여 넣어 주세요.')
      return
    }
    navigate('/assistant?seed=1')
  }
  // D-831 한 마디에 여러 일('택시비 2만 원 비용으로 적고 내일 10시 세무사 통화 일정에 넣어 줘') — 마디마다 같은 길로 차례로.
  //   판이 서로 다르면(쓴 돈 · 넣을 할 일 · 결과 한 장 …) 같이 보이게 바로 하고, 같은 판을 또 써야 하는 마디부터는 '이어서 할 말' 로 남겨 한 번 누르게 한다(앞 판의 [되돌리기] 가 가려지지 않게).
  const [nextSays, setNextSays] = useState<string[]>([])
  /** 판마다 마지막으로 쓴 차례(작을수록 위) */
  const [panelSeq, setPanelSeq] = useState<Record<string, number>>({})
  const seqNo = useRef(0)
  const touchPanel = (panel: string) => {
    seqNo.current += 1
    const n = seqNo.current
    setPanelSeq((cur) => ({ ...cur, [panel]: n }))
  }
  const panelOf = (plan: CommandPlan): string | null =>
    plan.kind === 'todo' ? 'todo' : plan.kind === 'todo-edit' ? 'todo-edit' : plan.kind === 'fee' || plan.kind === 'stage' || plan.kind === 'client-edit' || plan.kind === 'sent-tick' || plan.kind === 'doc-tick' ? 'act' : isQuickPlan(plan) ? 'quick' : runnable(plan) ? 'run' : null
  const runParts = (parts: readonly CompoundPart[]): boolean => {
    const used = new Set<string>()
    let done = 0
    for (const part of parts) {
      const panel = panelOf(part.plan)
      if (!panel || (panel !== 'run' && used.has(panel))) break
      if (!command(part.text, done > 0)) break
      touchPanel(panel)
      used.add(panel)
      done += 1
    }
    if (done === 0) return false
    setNextSays(parts.slice(done).map((x) => x.text))
    return true
  }
  // D-833 이어 묻기 — 앞에 한 말(10분 안)을 이어받아 '주소는?' · '내일은?' · '다움에너지는?' 을 온전한 말로 고쳐 같은 길로(묻는 말만 이어받는다)
  const lastSay = useRef<LastSay | null>(null)
  // D-834 말로 끝까지 — 한 번 누르는 판(넣을 할 일 · 쓴 돈으로 적기 · 입금으로 적기 …)이 하나만 떠 있으면 '응 · 적어 줘' 는 그 단추 · '아니 · 취소' 는 판 닫기
  const pendingAsk = (): { yes: () => void; no: () => void } | null => {
    const list: { yes: () => void; no: () => void }[] = []
    if (todo.waiting) list.push({ yes: () => void todo.save(), no: todo.close })
    if (quick.state && !quick.state.busy && !quick.state.undo && onePrimary(quick.state.result?.actions)) list.push({ yes: () => quick.act(), no: quick.close })
    const act = clientAct.state
    if (act && !act.busy && !act.undo && act.result?.actions?.length === 1) {
      const id = act.result.actions[0].id
      list.push({ yes: () => clientAct.act(id), no: clientAct.close })
    }
    // D-904 가리키는 말로 이어받은 할 일 고치기 — 그 줄 하나를 보여 주고 기다리는 판
    const edit = todoEdit.state
    if (edit && !edit.busy && edit.phase === 'choose' && edit.cmd.ask && edit.choices.length === 1) {
      const row = edit.choices[0]
      list.push({ yes: () => todoEdit.pick(row), no: todoEdit.close })
    }
    return list.length === 1 ? list[0] : null
  }
  /** D-884 지금 올려 둔 서류를 그 업체 서류 올리기(또는 새 업체 등록 창)로 — 어느 업체인지는 말한 이름 · [+] 로 고른 업체 · 서류 속 회사(번호 · 이름) */
  const putDocs = async (ask: 'vault' | 'new', said: string) => {
    const sent = readyDocs
    // D-893 갈 곳 정하기는 한 곳(services/docPut — 오른쪽 AI 도우미와 같은 함수)
    const { docPutOf } = await import('../../services/docPut')
    const put = await docPutOf(ask, said, pinned ?? '', sent.map((d) => ({ fileName: d.file.name, text: d.text, method: d.method })), clients, homeAliases())
    const nameOf = (id: string) => byId.get(id)?.companyName ?? '업체'
    if (put.to === 'card' || put.to === 'receipt') {
      ;(put.to === 'card' ? handCards : handReceipts)(sent.map((d) => d.file))
      setText('')
      setDocs([])
      navigate(put.to === 'card' ? CARD_PATH : RECEIPT_PATH)
      return
    }
    if (put.to === 'many') {
      showToast(`어느 업체 서류인지 정하지 못했어요(${put.candidates.map(nameOf).join(' · ')}) — 업체 이름을 같이 말해 주세요`)
      return
    }
    if (put.to === 'exists') {
      showToast(`${josa(nameOf(put.clientId), '은/는')} 이미 등록된 업체예요 — "${nameOf(put.clientId)} 서류함에 넣어 줘" 라고 말해 주세요`)
      return
    }
    // 어느 회사 서류인지 서류에서도 읽지 못했으면(회의 메모 · 번호 없는 글) 새 업체 등록 창으로 넘기지 않고 묻는다 — AI 비서와 같은 갈래(D-884)
    if (put.to === 'unknown') {
      showToast('어느 업체 서류인지 찾지 못했어요 — 업체 이름을 같이 말해 주세요(예: "○○ 서류함에 넣어 줘")')
      return
    }
    const handed = sent.map((d) => ({ file: d.file, text: d.text, method: d.method }))
    setText('')
    setDocs([])
    if (put.to === 'client') {
      handDocsTo(put.clientId, handed)
      showToast(`${nameOf(put.clientId)} 서류 올리기로 넘겼어요 — 그 화면에서 서류함에 저장해요`)
      navigate(`/ops/clients/${encodeURIComponent(put.clientId)}`)
    } else {
      handNewClientDocs(handed)
      showToast(put.name ? `등록된 업체가 아니에요(${put.name}) — 새 업체 등록 창으로 넘겼어요` : '새 업체 등록 창으로 넘겼어요 — 서류로 칸을 채워요')
      navigate('/ops/clients?new=1')
    }
  }
  const submit = (said: string, keepNext = false) => {
    if (unread) {
      if (said.trim() || readyDocs.length) setHeld({ said, keepNext, say: true })
      return
    }
    // D-770 답을 소리로 듣는 중이면 — 누른 이 순간에 소리 길을 열어 둔다(휴대폰은 누른 순간에만 열린다)
    primeSpeech()
    // D-884 올린 서류를 '서류함에 넣어 줘 · 올려 줘 · 이 서류로 업체 등록해 줘' — AI 답을 기다리지 않고 답 아래 [서류함에 넣기] 단추와 같은 길로(AI 0)
    if (!reading && !busy) {
      if (readyDocs.length > 0) {
        const ask = fileAsk(said, { hasFile: true })
        if (ask) {
          void putDocs(ask, said)
          return
        }
      } else if (docs.length === 0) {
        // 앞서 올리고 아직 저장하지 않은 서류(답 아래 단추가 남아 있는 것) — 가장 최근 것
        const waitingDocs = [...turns].reverse().find((t) => t.docs && !t.docs.saved && docsOfTurn(t.id).length > 0)
        // D-889 바로 앞 줄이 그 서류였으면 '넣어줘' 한 마디도(AI 비서와 같은 읽기)
        if (waitingDocs && fileAsk(said, { hasEarlier: true, recent: turns.at(-1)?.id === waitingDocs.id })) {
          setText('')
          handTurnDocs(waitingDocs, navigate)
          return
        }
      }
    }
    const answer = docs.length > 0 ? null : confirmSay(said)
    const waiting = answer ? pendingAsk() : null
    if (answer && waiting) {
      setText('')
      if (answer === 'yes') waiting.yes()
      else waiting.no()
      return
    }
    if (!keepNext) setNextSays([])
    // D-857 그 말만으로 열리는 메뉴 화면이 있으면('설정 열어 줘') 앞 말의 업체 화면으로 이어받지 않는다
    // (화면 찾기 표를 아직 못 받았으면 화면을 여는 말은 모두 이어받지 않는다)
    const find = screens.search
    const opensScreen = (s: string) => (find ? !!openCommandTarget(s, (q) => find(q, 3).filter((h) => !h.path.startsWith('/guide?'))) : commandSubject(s) !== null)
    // D-863 고쳐 말한 화면 이름('스레드 열어 줘' → '아니 릴스')은 화면 찾기 표에서 실제로 찾아질 때만
    const findsScreen = (s: string) => !!find && !!openCommandTarget(s, (q) => find(q, 3).filter((h) => !h.path.startsWith('/guide?')))
    const follow = docs.length > 0 ? null : followUp(said, lastSay.current, Date.now(), { ...planCtxNow(), opensScreen, findsScreen, todoPending: todo.waiting })
    const raw = follow ? follow.text : said
    if (raw.trim()) {
      lastSay.current = { q: raw.trim(), at: Date.now() }
      // D-869 찾기 · 오른쪽 판에서 이어 물어도 이 말을 이어받게
      rememberSaid(raw.trim())
    }
    const parts = docs.length > 0 || follow?.confirm ? null : compoundParts(raw, planCtxNow())
    if (parts && runParts(parts)) return
    if (command(raw, false, !!follow?.confirm)) return
    // D-916 업체 이름이 조금 틀리게 들어온 말('다음 에너지 잔금 받았어') — 고친 말이 길잡이에 읽히면 '혹시 다움에너지 말씀이세요?' 한 장
    const fix = docs.length > 0 ? null : nearClientFix(raw, clients, homeAliases())
    if (fix && planCommand(fix.fixed, planCtxNow())) {
      todo.fold()
      todoEdit.fold()
      clientAct.fold()
      setText('')
      setOpen(true)
      quick.run(raw, { kind: 'name-fix', cmd: fix })
      return
    }
    // 다른 말을 보내면 할 일 판은 접는다(넣은 것은 그대로)
    todo.fold()
    todoEdit.fold()
    quick.fold()
    clientAct.fold()
    void go(raw).then((opened) => {
      if (!opened) send(raw)
    })
  }

  // D-829 넘어온 말 — 여기서 적어 보낸 것과 같은 길로(한 번만)
  const autoAsked = useRef(0)
  const submitRef = useRef(submit)
  submitRef.current = submit
  const sendRef = useRef(send)
  sendRef.current = send
  // D-1069 읽는 동안 보낸 말 — 다 읽히면 그 말 그대로 한 번
  useEffect(() => {
    if (unread || !held) return
    setHeld(null)
    if (held.say) submitRef.current(held.said, held.keepNext)
    else sendRef.current(held.said, held.clientId)
  }, [unread, held])
  // D-899 AI 가 알아들은 '시킬 말' — 방금 온 AI 답(맨 끝 줄)에서 한 번만 길잡이로 읽어 본다(AI 비서와 같은 함수).
  //   읽기만 하는 한 장은 그 자리에서 바로(적던 글은 그대로 · 10분 안의 답만) · 쓰는 일 · 화면 이동은 답 아래 [바로 하기] 한 번 · 안 읽히면 버린다.
  //   서류를 같이 올린 줄은 답 아래 단추([서류함에 넣기])가 그 일을 한다 — 여기서 읽지 않는다.
  const lastTurn = turns.at(-1)
  useEffect(() => {
    const t = lastTurn
    if (!t || t.status !== 'ai' || !t.answer || t.doSay !== undefined || t.docs) return
    const dos = t.answer.dos ?? []
    const find = screens.search
    const steps = dos.length ? doSaysOf(dos, t.q, planCtxNow(), { noFiles: true, opensScreen: (x) => !!find && !!openCommandTarget(x, (q) => find(q, 3).filter((h) => !h.path.startsWith('/guide?'))) }) : []
    const fresh = Date.now() - Date.parse(t.at) < 10 * 60_000
    if (steps.length > 1) {
      // D-902 여러 걸음 — AI 비서와 같은 차례(D-901): 앞쪽의 읽기만 하는 걸음은 그 자리에서 한 장씩 · 첫 쓰는 일부터는 뒤의 읽기까지 한 번씩 누르게
      const parts = splitSteps(steps)
      const typed = text
      const shown: string[] = []
      const taps: string[] = []
      for (const st of parts.shown) {
        // 못 보여 준 걸음(오래된 답 · 이 대화창이 한 장으로 답하지 않는 말)은 버리지 않고 누르게 남긴다
        if (fresh && command(st.say, true)) shown.push(st.say)
        else taps.push(st.say)
      }
      taps.push(...parts.taps.map((x) => x.say))
      if (shown.length) {
        setText(typed)
        lastSay.current = { q: shown[shown.length - 1], at: Date.now() }
        rememberSaid(shown[shown.length - 1])
      }
      markDoSteps(t.id, shown, taps)
      return
    }
    const hit = steps[0] ?? null
    if (!hit) {
      markDoSay(t.id, '', false)
      return
    }
    let ran = false
    if (hit.auto && fresh) {
      const typed = text
      ran = command(hit.say, true)
      if (ran) {
        setText(typed)
        lastSay.current = { q: hit.say, at: Date.now() }
        rememberSaid(hit.say)
      }
    }
    markDoSay(t.id, hit.say, ran)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastTurn?.id, lastTurn?.status, lastTurn?.doSay])
  useEffect(() => {
    if (!autoAsk || autoAsked.current === autoAsk.id) return
    autoAsked.current = autoAsk.id
    setOpen(true)
    submitRef.current(autoAsk.text)
  }, [autoAsk])
  // D-1053 대화창이 붙기 전에 적은 글 · 누른 [보내기] 를 이어받는다(한 번만)
  const started = useRef(false)
  useEffect(() => {
    if (!start || started.current) return
    started.current = true
    if (start.send && start.text.trim()) {
      setOpen(true)
      if (start.pick && !start.pick.say) sendRef.current(start.text, start.pick.clientId)
      else submitRef.current(start.text)
      return
    }
    if (start.text) setText(start.text)
    if (start.focus) {
      const el = box.current
      el?.focus({ preventScroll: true })
      window.setTimeout(() => el?.setSelectionRange(el.value.length, el.value.length), 0)
    }
  }, [start])

  // D-759 말로 적기 — 조용해도 3분까지 기다린다(GPT · Claude 처럼) · 듣는 동안 파동 · [✓] 로 끝 · [✕] 로 버림 · 듣는 중 [보내기] = 끝 + 보내기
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
      if (full.trim()) submit(full)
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
    setOpen(true)
    dict.start()
  }
  const cancelMic = () => {
    sendAfterMic.current = false
    dict.cancel()
    setText(micBase)
  }
  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (listening) {
      sendAfterMic.current = true
      dict.stop('user')
      return
    }
    submit(text)
  }
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // 한글 조합 중 Enter 는 글자 확정 — 보내지 않는다
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      if (listening) {
        sendAfterMic.current = true
        dict.stop('user')
        return
      }
      submit(text)
    }
  }
  const clear = () => {
    // U2 대화를 지운 직후에는 펼친 채로(질문 세 줄이 바로 보이게) — 한 줄로 접히면 다음 질문을 찾기 어렵다
    setOpen(true)
    const prev = clearHomeTurns()
    showToast('대화를 지웠습니다', { label: '되돌리기', onClick: () => restoreHomeTurns(prev) })
  }

  // D-1063 휴대폰 — '적을까요? · 넣을까요?' 판의 누르는 단추가 아래 메뉴에 가려 있으면 보이는 데까지 올린다(답은 떴는데 누를 것이 안 보였다)
  const root = useRef<HTMLElement>(null)
  const waitingPanel = todo.waiting ? `todo|${todo.cmd?.q}` : quick.state?.result?.actions?.length && !quick.state.undo ? `quick|${quick.state.q}|${quick.state.result.title}` : clientAct.state?.result?.actions?.length && !clientAct.state.undo ? `act|${clientAct.state.q}|${clientAct.state.result.title}` : ''
  useEffect(() => {
    if (!waitingPanel || !window.matchMedia('(max-width: 1023px)').matches) return
    const id = window.setTimeout(() => {
      const kind = waitingPanel.split('|')[0]
      const panel = root.current?.querySelector<HTMLElement>(kind === 'todo' ? '[data-testid="home-ask-cmd"]' : kind === 'quick' ? '[data-testid="home-quick"]' : '[data-testid="home-act"]')
      const menu = document.querySelector<HTMLElement>('[data-testid="mobile-nav"]')?.offsetHeight ?? 0
      const box = panel?.getBoundingClientRect()
      if (!box || box.bottom <= window.innerHeight - menu - 8) return
      panel?.style.setProperty('scroll-margin-bottom', `${menu + 12}px`)
      panel?.scrollIntoView({ block: 'end', behavior: 'smooth' })
    }, 120)
    return () => window.clearTimeout(id)
  }, [waitingPanel])

  const pinnedName = pinned ? byId.get(pinned)?.companyName ?? '' : ''
  // D-1063 몇 시간 지나 다시 연 화면 — 어제 나눈 대화가 첫 화면을 채우지 않게 접어 둔다([지난 대화 n개 보기] 로 그대로 펼친다 · 지우지 않는다)
  const stale = !showOld && turns.length > 0 && turns.every((t) => t.status !== 'pending' && openedAt - Date.parse(t.at) > STALE_MS)
  const talk = stale ? NO_TURNS : turns
  const shown = showOld ? turns : talk.slice(-2)
  // 대화 · 올린 서류 · 고른 업체 · 적던 글이 있으면 늘 펼친 채로(지금처럼)
  const expanded = big || open || talk.length > 0 || docs.length > 0 || !!pinned || !!text || menu || picking || listening || over || !!cmd || runs.length > 0
  // D-638 큰 대화창인데 아직 아무것도 안 한 처음 — 인사 · 입력칸 · 질문 한 줄(가로)만. 누르면 안내 · 질문 세 줄
  const idleBig = big && !open && talk.length === 0 && docs.length === 0 && !pinned && !text && !menu && !picking && !listening && !over && !cmd && runs.length === 0

  return (
    <section
      ref={root}
      aria-label="무엇이든 물어보기"
      data-testid="home-ask"
      data-open={expanded ? '1' : '0'}
      // D-498 서류를 끌어다 놓아도 된다
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return
        e.preventDefault()
        setOver(false)
        void addFiles(Array.from(e.dataTransfer.files))
      }}
      data-big={big ? '1' : '0'}
      className={expanded ? `relative rounded-(--radius-panel) border bg-white px-3 ${idleBig ? 'py-4 sm:px-8 sm:py-5' : 'py-5 sm:px-8 sm:py-7'} ${over ? 'border-brand-400' : 'border-slate-200'}` : ''}
    >
      <input
        ref={fileRef}
        type="file"
        multiple
        hidden
        accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.hwp,.hwpx,.doc,.docx,.xls,.xlsx,.txt,.pptx"
        onChange={(e) => {
          const list = Array.from(e.target.files ?? [])
          e.target.value = ''
          void addFiles(list)
        }}
        data-testid="home-ask-file"
      />
      {/* 목차 제목이 아니라 인사 — 목차 설명(ⓘ) 규칙(D-192)은 h2 목차에만 */}
      {expanded && (
        <>
          {/* G8 휴대폰 · 글자 '매우 크게' 에서 가운데 제목이 오른쪽 위 [한 줄로] 와 겹쳤다 —
              휴대폰은 제목 | 단추 한 줄(제목은 왼쪽 · 남는 폭에서 줄바꿈), 넓은 화면은 예전처럼 가운데 제목 + 오른쪽 위 단추 */}
          <div className={talk.length === 0 ? 'flex items-start gap-2 sm:block' : ''}>
            <p className={`leading-snug font-bold break-keep text-slate-900 ${talk.length === 0 ? 'min-w-0 flex-1 pt-1.5 text-left sm:px-20 sm:pt-0 sm:text-center' : 'text-center'} ${idleBig ? 'text-[1.2rem]' : 'text-[1.2rem] sm:text-[1.55rem]'}`} data-testid="home-ask-title">
              무엇을 도와드릴까요?
            </p>
            {/* D-638 크게 / 한 줄로 — 이 기기에 기억 */}
            {talk.length === 0 && (
              <button type="button" onClick={() => keepBig(!big)} className="tap t-meta inline-flex min-h-10 shrink-0 items-center rounded-(--radius-control) px-2.5 font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-800 sm:absolute sm:top-2 sm:right-2 sm:min-h-8" data-testid="home-ask-size-toggle" aria-pressed={big}>
                {big ? '한 줄로' : '늘 크게'}
              </button>
            )}
          </div>
          {!idleBig && (
            <p className="t-sub mt-1 text-center break-keep text-slate-500" data-testid="home-ask-guide">
              {customer ? '업체 이름과 함께 물어보거나 서류를 올리면 그 업체 자료로 답해요' : '업체 이름과 함께 물어보거나 서류를 올리면 모듈 판정까지 보고 답해요'}
            </p>
          )}
        </>
      )}

      <form onSubmit={onSubmit} className={`relative mx-auto ${expanded ? (idleBig ? 'mt-3' : 'mt-4') : ''} flex w-full max-w-3xl items-end gap-1 rounded-[26px] border border-slate-300 bg-white py-1.5 pr-1.5 pl-1.5 shadow-sm focus-within:border-violet-400`} data-testid="home-ask-form">
        {listening ? (
          // D-759 듣는 동안 [+] 자리는 [✕] — 받아 적은 말을 버리고 처음 글로
          <button type="button" aria-label="받아 적기 취소" onClick={cancelMic} className="tap flex size-10 shrink-0 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100" data-testid="home-ask-mic-cancel">
            <X aria-hidden="true" className="size-5" />
          </button>
        ) : (
        <div ref={menuRef} className="relative shrink-0">
          <button type="button" aria-label="업체 고르기 · 서류로 새 업체" aria-expanded={menu} onClick={() => setMenu((v) => !v)} className="tap flex size-10 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100" data-testid="home-ask-plus" data-guide={menu ? undefined : 'fn-ask-plus'}>
            <Plus aria-hidden="true" className="size-5" />
          </button>
          {menu && (
            <div className="absolute bottom-12 left-0 z-40 w-64 rounded-(--radius-control) border border-slate-200 bg-white p-1.5 shadow-(--shadow-overlay)" data-testid="home-ask-menu">
              <button type="button" onClick={() => { setMenu(false); fileRef.current?.click() }} className="tap t-body flex w-full items-center gap-2 rounded-[8px] px-3 py-2 text-left text-slate-800 hover:bg-slate-50" data-testid="home-ask-attach">
                <FileUp aria-hidden="true" className="size-4 text-slate-500" /> 서류 올리기(사업자등록증 · 재무제표 …)
              </button>
              <button type="button" onClick={() => { setMenu(false); setPicking(true) }} className="tap t-body flex w-full items-center gap-2 rounded-[8px] px-3 py-2 text-left text-slate-800 hover:bg-slate-50" data-testid="home-ask-pick-open">
                <Building2 aria-hidden="true" className="size-4 text-slate-500" /> 어느 업체 이야기인지 고르기
              </button>
              <button type="button" onClick={() => { setMenu(false); navigate('/ops/clients?new=1') }} className="tap t-body flex w-full items-center gap-2 rounded-[8px] px-3 py-2 text-left text-slate-800 hover:bg-slate-50">
                <FileText aria-hidden="true" className="size-4 text-slate-500" /> 서류로 새 업체 등록
              </button>
            </div>
          )}
        </div>
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          {docs.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 px-1 pt-1" data-testid="home-ask-docs">
              {docs.map((d) => (
                <span key={d.id} className="t-sub inline-flex max-w-full items-center gap-1 rounded-full border border-slate-300 bg-white py-0.5 pr-1 pl-2.5 text-slate-700" data-testid="home-ask-doc" data-status={d.status} title={d.note || d.file.name}>
                  {d.status === 'reading' ? <Loader2 aria-hidden="true" className="size-3.5 shrink-0 animate-spin" /> : <Paperclip aria-hidden="true" className="size-3.5 shrink-0 text-slate-500" />}
                  {/* 종류를 알면 종류만(긴 파일 이름은 마우스를 올리면) — 휴대폰에서 '사업자등…' 으로 잘리지 않게 */}
                  <span className="max-w-[14rem] truncate">{d.status === 'reading' ? `${d.file.name} 읽는 중` : d.label || d.file.name}</span>
                  <button type="button" aria-label={`${d.file.name} 빼기`} onClick={() => setDocs((cur) => cur.filter((x) => x.id !== d.id))} className="tap flex size-6 items-center justify-center rounded-full hover:bg-slate-100">
                    <X aria-hidden="true" className="size-3.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
          {(pinnedName || picking) && (
            <div className="flex flex-wrap items-center gap-1.5 px-1 pt-1">
              {picking ? (
                <select
                  autoFocus
                  value={pinned}
                  onChange={(e) => { setPinned(e.target.value); setPicking(false); box.current?.focus() }}
                  onBlur={() => setPicking(false)}
                  className="t-sub max-w-full rounded-full border border-slate-300 bg-white px-3 py-1"
                  data-testid="home-ask-pick"
                >
                  <option value="">업체 고르기</option>
                  <ClientPickerOptions clients={live.map((c) => ({ id: c.id, companyName: c.companyName }))} />
                </select>
              ) : (
                <span className="t-sub inline-flex max-w-full items-center gap-1 rounded-full border border-brand-200 bg-white py-0.5 pr-1 pl-2.5 font-semibold text-brand-700" data-testid="home-ask-pinned">
                  <span className="truncate">{pinnedName}</span>
                  <button type="button" aria-label="업체 빼기" onClick={() => setPinned('')} className="tap flex size-6 items-center justify-center rounded-full hover:bg-slate-100">
                    <X aria-hidden="true" className="size-3.5" />
                  </button>
                </span>
              )}
            </div>
          )}
          <textarea
            ref={box}
            rows={1}
            value={liveText}
            readOnly={listening}
            maxLength={ASK_MAX_CHAT}
            onChange={(e) => {
              if (!listening) setText(e.target.value)
            }}
            onPaste={(e) => {
              const talk = listening ? '' : pastedTalk(e)
              if (talk && command(text.trim() ? `${text.trim()}\n${talk}` : talk)) e.preventDefault()
            }}
            onKeyDown={onKey}
            onFocus={() => {
              setOpen(true)
              setTouched(true)
            }}
            // 휴대폰은 칸이 좁아 긴 예시가 두 줄로 잘린다 — 짧게
            placeholder={listening ? (phone ? '말씀하세요 — 듣고 있어요' : '말씀하세요 — 예: 내일 오후 3시 ○○ 미팅 일정에 넣어 줘') : !expanded && !phone ? '무엇이든 물어보세요 · 업체 이름과 함께' : readyDocs.length && !phone ? '서류만 보내도 돼요 — 무엇을 제안할지 정리해요' : pinnedName ? (phone ? '무엇이 궁금하세요?' : `${pinnedName} — 무엇이 궁금하세요?`) : phone ? '무엇이든 물어보세요' : customer ? '예: 내일 오후 3시 ○○ 미팅 일정에 넣어 줘' : '예: ○○ 1차 미팅 — 무엇을 제안할까?'}
            aria-label="질문"
            // G8 빈 칸의 안내 글은 한 줄로(넘치면 … ) — 큰 글자 휴대폰에서 두 줄째가 칸 밖으로 잘렸다
            className={`t-body min-h-10 w-full resize-none ${liveText ? 'overflow-y-auto' : 'overflow-hidden placeholder-shown:text-ellipsis placeholder-shown:whitespace-nowrap'} bg-transparent px-1.5 py-2 leading-snug text-slate-900 outline-none placeholder:text-slate-400`}
            data-testid="home-ask-input"
          />
          {listening && (
            // D-759 듣고 있어요 — 흐르는 파동 · 지난 시간 · 조용하면 '3분까지 기다려요'
            <DictationBar speaking={dict.speaking} elapsedMs={dict.elapsedMs} idleLeftMs={dict.idleLeftMs} prefix="home-ask" />
          )}
        </div>
        {!listening && <ModelPicker popover className="max-w-[11.5rem] shrink-0 max-sm:hidden" testId="home-ask-model" />}
        {dict.supported && (
          <button type="button" aria-label={listening ? '받아 적기 끝' : '말로 적기'} aria-pressed={listening} onClick={listening ? () => dict.stop('user') : startMic} data-guide="fn-ask-voice" className={`tap flex size-10 shrink-0 items-center justify-center rounded-full ${listening ? 'bg-slate-900 text-white hover:bg-slate-700' : 'text-slate-600 hover:bg-slate-100'}`} data-testid="home-ask-mic" data-listening={listening ? '1' : '0'}>
            {listening ? <Check aria-hidden="true" className="size-5" /> : <Mic aria-hidden="true" className="size-5" />}
          </button>
        )}
        <button type="submit" aria-label="보내기" disabled={busy || reading || !!held || (!liveText.trim() && readyDocs.length === 0)} className="tap flex size-10 shrink-0 items-center justify-center rounded-full bg-violet-600 text-white hover:bg-violet-700 disabled:bg-slate-200 disabled:text-slate-400" data-testid="home-ask-send">
          {busy || held ? <Loader2 aria-hidden="true" className="size-5 animate-spin" /> : <ArrowUp aria-hidden="true" className="size-5" />}
        </button>
      </form>
      {held && (
        <p role="status" className="t-sub mx-auto mt-2 w-full max-w-3xl px-1 break-keep text-slate-600" data-testid="home-ask-held">
          업체 기록을 읽는 중이에요 — 다 읽으면 바로 답할게요.
        </p>
      )}

      {/* D-638 화면 · 기능 이름을 치면 바로 가기 — 누르면 그 화면(묻지 않아도 된다) */}
      {jumps.length > 0 && (
        <div className="mx-auto mt-2 flex w-full max-w-3xl flex-wrap items-center gap-1.5 px-1" data-testid="home-ask-jumps">
          <span className="t-meta font-semibold text-slate-500">바로 가기</span>
          {jumps.map((h) => (
            <button key={`${h.path}|${h.label}`} type="button" onClick={() => { setText(''); navigate(h.path) }} title={h.sublabel} className="tap t-sub inline-flex min-h-10 max-w-full items-center gap-1 rounded-full border border-slate-200 bg-white px-3 font-semibold text-slate-700 hover:border-brand-300 hover:bg-slate-50 sm:min-h-8" data-testid="home-ask-jump" data-path={h.path}>
              <span className="truncate">{h.label}</span>
              <ArrowRight aria-hidden="true" className="size-3.5 shrink-0 text-slate-400" />
            </button>
          ))}
        </div>
      )}

      {/* D-831 판은 쓴 차례대로 — 이어 말한 일('…적고 …넣어 줘')이 말한 순서로 보이게(평소에는 한 번에 한 판) */}
      {(['run', 'todo', 'quick', 'act', 'todo-edit'] as const)
        .slice()
        .sort((x, y) => (panelSeq[x] ?? 0) - (panelSeq[y] ?? 0))
        .map((panel) => (
          <Fragment key={panel}>
            {panel === 'run' && runs.length > 0 && (
              // D-761 말로 시킨 일 — 내 말 → 도우미(규칙) 결과 한 장 · 하는 동안 점 세 개(작업판에도 한 줄)
              <div className="mx-auto mt-4 flex w-full max-w-3xl flex-col gap-3" data-testid="home-ask-runs">
                {runs.map((r) => (
                  <div key={r.id} className="flex flex-col gap-2" data-testid="home-ask-run">
                    <MeBubble testId="home-ask-run-q">{r.q}</MeBubble>
                    {r.result ? (
                      <CommandResultCard result={r.result} onContinue={customer ? undefined : () => continueRun(r.q, r.result as CommandResult)} onSay={(say) => setText(say)} />
                    ) : r.failed ? (
                      <BotRow ai={false}>
                        <p className="t-sub rounded-2xl rounded-tl-md border border-slate-200 bg-white px-3.5 py-3 text-danger-700">하지 못했어요 — 다시 말해 주세요</p>
                      </BotRow>
                    ) : (
                      <TypingBubble testId="home-ask-run-pending" name="도우미" label="모듈을 돌리는 중" note="모듈을 돌리는 중…" />
                    )}
                  </div>
                ))}
              </div>
            )}
            {panel === 'todo' && cmd && (
              <TodoCommandCard
                q={cmd.q}
                items={cmd.items}
                today={todayLocalDate()}
                savedCount={cmd.saved.length}
                part={cmd.part}
                busy={cmd.busy}
                clientName={(id) => byId.get(id)?.companyName ?? ''}
                onChange={todo.setItems}
                onSave={() => void todo.save()}
                onCancel={todo.close}
                onUndo={() => void todo.undo()}
                onOpenCalendar={() => navigate('/ops/calendar')}
                canAppt={(it) => todo.canAppt(it, byId.get(it.clientId ?? ''))}
                apptKept={(it) => todo.apptKept(it, byId.get(it.clientId ?? ''))}
                onAppt={(key) => {
                  // 옮기고 나면 '그거 4시로 바꿔 줘' 가 가리킬 할 일이 없다 — 다른 할 일을 고치지 않게 앞 말을 잊는다
                  lastSay.current = null
                  void todo.toAppt(key)
                }}
                moved={cmd.moved}
              />
            )}
            {panel === 'quick' && quick.state && (
              <div className="mx-auto mt-4 flex w-full max-w-3xl flex-col gap-2" data-testid="home-quick" data-busy={quick.state.busy ? '1' : '0'}>
                <MeBubble>{quick.state.q}</MeBubble>
                {quick.state.result ? (
                  <CommandResultCard result={quick.state.result} testId="home-quick-card" onAction={quick.state.undo ? undefined : quick.act} onUndo={quick.state.undo ? quick.undo : undefined} onClose={quick.close} busy={quick.state.busy} onSay={(say) => setText(say)} />
                ) : (
                  <TypingBubble testId="home-quick-pending" name="도우미" label="하는 중" note="하는 중…" />
                )}
              </div>
            )}
            {panel === 'act' && clientAct.state && (
              <div className="mx-auto mt-4 flex w-full max-w-3xl flex-col gap-2" data-testid="home-act" data-busy={clientAct.state.busy ? '1' : '0'}>
                <MeBubble>{clientAct.state.q}</MeBubble>
                {clientAct.state.result ? (
                  <CommandResultCard result={clientAct.state.result} testId="home-act-card" onAction={clientAct.state.undo ? undefined : clientAct.act} onUndo={clientAct.state.undo ? clientAct.undo : undefined} onClose={clientAct.close} busy={clientAct.state.busy} />
                ) : (
                  <TypingBubble testId="home-act-pending" name="도우미" label="하는 중" note="하는 중…" />
                )}
              </div>
            )}
            {panel === 'todo-edit' && todoEdit.state && (
              <TodoEditCard
                state={todoEdit.state}
                today={todayLocalDate()}
                clientName={(id) => byId.get(id)?.companyName ?? ''}
                onPick={todoEdit.pick}
                onUndo={todoEdit.undo}
                onClose={todoEdit.close}
                onOpenCalendar={() => navigate('/ops/calendar')}
              />
            )}
          </Fragment>
        ))}

      {nextSays.length > 0 && (
        // D-831 이어 말한 것 가운데 아직 안 한 말 — 한 번 누르면 그 말을 한다
        <div className="mx-auto mt-3 flex w-full max-w-3xl flex-wrap items-center gap-1.5 px-1" data-testid="home-ask-queue">
          <span className="t-sub text-slate-500">이어서 할 말</span>
          {nextSays.map((say, i) => (
            <button
              key={`${i}|${say}`}
              type="button"
              onClick={() => {
                setNextSays((cur) => cur.filter((_, k) => k !== i))
                submit(say, true)
              }}
              className="tap t-sub inline-flex min-h-10 max-w-full items-center rounded-full border border-slate-200 bg-white px-3 text-left font-semibold break-keep text-slate-700 hover:border-brand-300 hover:bg-slate-50 sm:min-h-9"
              data-testid="home-ask-queue-say"
            >
              {say}
            </button>
          ))}
        </div>
      )}

      {!expanded ? null : idleBig ? (
        // D-638 처음 큰 대화창 — 질문은 가로 한 줄(눌러 바로 묻기 · 휴대폰은 옆으로 넘김)
        <IdleChips suggestions={suggestions} touched={touched} disabled={busy} onPick={(x) => (x.say ? submit(x.text) : send(x.text, x.clientId))} />
      ) : talk.length === 0 ? (
        <ul className="mx-auto mt-3 flex w-full max-w-3xl flex-col" data-testid="home-ask-suggest">
          {suggestions.map((s) => {
            const Icon = ICON[s.icon]
            return (
              <li key={s.text}>
                <button type="button" onClick={() => (s.say ? submit(s.text) : send(s.text, s.clientId))} disabled={busy} className="tap t-body flex w-full items-center gap-2.5 rounded-(--radius-control) px-3 py-2 text-left break-keep text-slate-700 hover:bg-slate-50" data-testid="home-ask-chip" data-icon={s.icon}>
                  <Icon aria-hidden="true" className="size-4.5 shrink-0 text-slate-500" />
                  <span className="min-w-0 flex-1">{s.text}</span>
                </button>
              </li>
            )
          })}
        </ul>
      ) : (
        <div className="chat-zoom mx-auto mt-4 flex w-full max-w-3xl flex-col gap-4" data-testid="home-ask-thread">
          <div className="flex items-center gap-2">
            {(turns.length > 2 || (showOld && turns.every((t) => openedAt - Date.parse(t.at) > STALE_MS))) && (
              <button type="button" onClick={() => setShowOld((v) => !v)} className="tap t-sub font-semibold text-slate-500 hover:text-slate-800" data-testid="home-ask-older">
                {showOld ? '지난 대화 접기' : `지난 대화 ${turns.length - 2}개 보기`}
              </button>
            )}
            {/* D-638 대화 글자 크기 −/+ (모든 대화창 같은 값) */}
            <ChatTextSize className="ml-auto" testId="home-ask-size" />
            <button type="button" onClick={clear} className="tap t-sub inline-flex items-center gap-1 text-slate-500 hover:text-slate-800" data-testid="home-ask-clear">
              <Trash2 aria-hidden="true" className="size-4" /> 대화 지우기
            </button>
          </div>
          {shown.map((t) => (
            <Turn key={t.id} turn={t} last={t.id === lastTurn?.id} onDo={(say) => submitRef.current(say)} onDoStep={(i, say) => {
              markDoStepDone(t.id, i)
              submitRef.current(say)
            }} live={preview && preview.id === t.id ? preview.text : ''} names={t.clientIds.map((id) => ({ id, name: byId.get(id)?.companyName ?? '' })).filter((x) => x.name)} record={byId.get(t.clientIds[0] ?? '') ?? null} onRecorded={onRecorded} onRecordTalk={onRecordTalk} />
          ))}
        </div>
      )}
      {stale && expanded && (
        <button type="button" onClick={() => setShowOld(true)} className="tap t-sub mx-auto mt-1 flex min-h-10 w-full max-w-3xl items-center px-3 text-left font-semibold text-slate-500 hover:text-slate-800" data-testid="home-ask-stale">
          지난 대화 {turns.length}개 보기
        </button>
      )}
    </section>
  )
}

/** D-498 답 아래 [서류함에 넣기] 와 같은 일 — 기존 업체는 그 업체 '서류 올리기'(D-187 넘기기), 새 업체는 '새 업체 등록' 창(서류로 칸이 채워진 채). D-884 말로도 같은 함수 */
function handTurnDocs(turn: HomeTurn, navigate: (to: string) => void) {
  const handed = docsOfTurn(turn.id).map((d) => ({ file: d.file, text: d.text, method: d.method }))
  const company = turn.docs?.company
  if (company?.clientId) {
    handDocsTo(company.clientId, handed)
    markDocsSaved(turn.id, 'client')
    navigate(`/ops/clients/${encodeURIComponent(company.clientId)}`)
  } else {
    handNewClientDocs(handed)
    markDocsSaved(turn.id, 'new')
    navigate('/ops/clients?new=1')
  }
}

function Turn({ turn, live = '', last = false, onDo, onDoStep, names, record, onRecorded, onRecordTalk }: { turn: HomeTurn; /** D-740 흐르는 답 */ live?: string; /** D-899 맨 끝 줄 — [바로 하기] 는 여기에만 */ last?: boolean; onDo?: (say: string) => void; /** D-902 여러 걸음 가운데 하나를 누름 */ onDoStep?: (index: number, say: string) => void; names: { id: string; name: string }[]; record?: ClientOpsRecord | null; onRecorded?: () => void; onRecordTalk?: HomeAskProps['onRecordTalk'] }) {
  // D-563 외부 구독 고객 계정 — 맞춤 진단서 · 말하기 대본(모듈 판정으로 만드는 것)은 띄우지 않는다
  const customer = useCustomerAudience()
  const [talkBusy, setTalkBusy] = useState(false)
  const { showToast } = useToast()
  const navigate = useNavigate()
  const auth = useContext(AuthContext)
  // D-499 '다음에 할 일' 한 줄 → 할 일(물어본 첫 업체에 · 내일 기한) — 한 번 누르면 끝
  const company = names[0]?.name ?? turn.docs?.company?.name ?? ''
  // D-1025 넣는 중인 줄 — 답을 기다리는 사이 또 눌러도 한 줄
  const addingTodo = useRef(new Set<number>())
  const addTodo = async (text: string, index: number) => {
    if (addingTodo.current.has(index)) return
    addingTodo.current.add(index)
    const today = todayLocalDate()
    const due = addDaysLocal(today, 1)
    try {
      await createJournalEntry(auth?.currentWorkspaceId ?? null, auth?.session?.user.id ?? null, {
        entryType: 'follow_up',
        entryDate: today,
        content: company && !text.includes(company) ? `${company} — ${text}` : text,
        clientId: names[0]?.id ?? null,
        dueDate: due,
      })
      markTodoDone(turn.id, index)
      onRecorded?.()
      showToast(`할 일에 넣었어요 · 기한 ${due.slice(5).replace('-', '/')}`)
    } catch {
      showToast('할 일에 넣지 못했습니다. 잠시 뒤 다시 눌러 주세요.')
    } finally {
      addingTodo.current.delete(index)
    }
  }
  const copyText = async (text: string, done: string) => {
    try {
      await navigator.clipboard.writeText(text)
      showToast(done)
    } catch {
      showToast('복사하지 못했습니다')
    }
  }
  const files = docsOfTurn(turn.id)
  // D-498 답 아래 한 번 — 기존 업체는 그 업체 '서류 올리기'(D-187 넘기기), 새 업체는 '새 업체 등록' 창(서류로 칸이 채워진 채)
  const saveDocs = () => handTurnDocs(turn, navigate)
  const [why, setWhy] = useState(false)
  const a = turn.answer
  const answerLines = () => (a ? [a.headline, ...a.items.flatMap((i) => [`- ${i.title}${i.amount ? ` (${i.amount})` : ''}`, ...(i.detail ? [`  ${i.detail}`] : []), ...(i.outline ?? []).map((o) => `  · ${o}`), ...(i.body ? [i.body] : [])]), ...(a.next?.length ? ['', '다음 할 일', ...a.next.map((n) => `- ${n}`)] : [])] : [])
  // D-734 AI 비서에서 이어서 — 이 물음 · 답을 AI 비서 새 대화로(AI 다시 안 부름 · 기억 · 파일 · 문서 판까지 그쪽에서)
  const viewingNow = useViewingPilot()
  const canContinue = !customer && viewingNow === null && turn.status === 'ai'
  const continueInAssistant = () => {
    try {
      sessionStorage.setItem('axmvp.assistant.seed', JSON.stringify({ q: turn.q, a: answerLines().join('\n'), clientId: names[0]?.id ?? '', at: Date.now() }))
    } catch {
      showToast('이 브라우저에서는 넘길 수 없어요 — 답을 복사해 AI 비서에 붙여 넣어 주세요.')
      return
    }
    navigate('/assistant?seed=1')
  }
  const copy = async () => {
    if (!a) return
    const lines = answerLines()
    try {
      await navigator.clipboard.writeText(lines.join('\n'))
      showToast('답을 복사했습니다')
    } catch {
      showToast('복사하지 못했습니다')
    }
  }
  return (
    <article className="flex flex-col gap-2" data-testid="home-ask-turn" data-status={turn.status}>
      {/* D-634 카카오톡처럼 — 내 말은 오른쪽 말풍선(다른 대화창과 같은 색) */}
      <MeBubble testId="home-ask-q">{turn.q}</MeBubble>
      {names.length > 0 && (
        <p className="t-meta flex flex-wrap items-baseline justify-end gap-x-1 self-end text-right text-slate-500" data-testid="home-ask-clients">
          이 업체 자료로:
          {names.map((n) => (
            <Link key={n.id} to={`/ops/clients/${encodeURIComponent(n.id)}?tab=smart`} className="tap font-semibold text-brand-700 hover:underline">
              {n.name}
            </Link>
          ))}
          {/* D-499 대표님께 드릴 한 장 — 누르면 그 업체 맞춤 진단서가 바로 열린다 */}
          {names[0] && !customer && (
            <Link to={`/ops/clients/${encodeURIComponent(names[0].id)}?tab=smart&diag=1`} onClick={() => requestDiagnosis(names[0].id)} className="tap ml-1 inline-flex items-center rounded-full border border-slate-300 bg-white px-2.5 py-0.5 font-semibold text-slate-700 hover:bg-slate-50" data-testid="home-ask-diag">
              맞춤 진단서
            </Link>
          )}
          {/* D-508 상담 자리에서 읽을 말 — 그 업체 판정 그대로 미팅 순서 · 고객에게 이렇게 말하세요 */}
          {names[0] && !customer && (
            <Link to={`/ops/clients/${encodeURIComponent(names[0].id)}?tab=smart&talk=1`} className="tap ml-1 inline-flex items-center rounded-full border border-slate-300 bg-white px-2.5 py-0.5 font-semibold text-slate-700 hover:bg-slate-50" data-testid="home-ask-talkscript">
              말하기 대본
            </Link>
          )}
        </p>
      )}
      {turn.docs && (
        <p className="t-meta flex flex-wrap items-center justify-end gap-1 self-end text-slate-500" data-testid="home-ask-turn-docs">
          <Paperclip aria-hidden="true" className="size-3.5" />
          {turn.docs.labels.map((l, i) => l || turn.docs?.names[i]).join(' · ')}
        </p>
      )}
      {turn.status === 'pending' && live ? (
        <StreamBubble testId="home-ask-pending" text={live} />
      ) : turn.status === 'pending' ? (
        <TypingBubble testId="home-ask-pending" name="도우미" label="자료를 모아 답을 쓰는 중" note="자료를 모아 답을 쓰는 중…" />
      ) : a ? (
        // D-634 답은 왼쪽 프로필 아래 말풍선 — AI 가 쓴 답만 'AI 도우미'(규칙으로 정리한 답은 '도우미')
        <BotRow ai={turn.status === 'ai'}>
        <div className="flex w-full min-w-0 flex-col gap-2.5 rounded-2xl rounded-tl-md border border-slate-200 bg-white px-3.5 py-3" data-testid="home-ask-answer">
          <p className="t-meta font-semibold" data-testid="home-ask-source">
            {turn.status === 'ai' ? (
              <span className="text-violet-700">AI 답{turn.model ? ` · ${turn.model}` : ''}</span>
            ) : (
              <span className="text-slate-500">
                자료로 바로 정리했어요(규칙){turn.why ? <span className="text-danger-700"> · AI 연결: {turn.why}</span> : ''}
              </span>
            )}
          </p>
          {/* D-621 AI 가 답했을 때 — 물어본 업체의 모듈 판정 줄을 답 위에 그대로(맞춤 추천 카드 · 모듈 화면과 같은 글 · 규칙 계산).
              AI 가 풀어 쓴 말이 모듈과 달라 보여도 판정은 이 줄이다. 규칙으로 정리한 답(AI 연결 없음)은 아래 줄들이 이미 그 판정이라 붙이지 않는다.
              서류를 같이 올린 질문은 '올린 서류까지 넣은 임시 판정' 이라(아직 저장 전) 저장된 기록의 판정 줄을 붙이지 않는다 — 두 글이 어긋나 보인다. */}
          {turn.status === 'ai' && record && !turn.docs && !customer && <AskVerdictPinLazy ask={turn.q} record={record} today={todayLocalDate()} />}
          <p className="t-body font-semibold break-keep text-slate-900" data-testid="home-ask-headline">
            {a.headline}
          </p>
          {/* D-888 AI 는 자료를 바꾸지 못한다 — '넣었습니다 · 옮겼습니다' 라고 답하면 그 답 바로 아래에(AI 비서와 같은 판정 함수) */}
          {turn.status === 'ai' && claimsAction(a.headline) ? (
            <p className="t-sub break-keep font-semibold text-red-700" data-testid="home-ask-claim">
              {CLAIM_NOTE}
            </p>
          ) : null}
          {/* D-899 AI 가 알아들은 '시킬 말' — 길잡이(규칙)가 읽은 말만. 읽기만 하는 한 장은 이미 같이 나왔고, 쓰는 일 · 화면 이동은 한 번 누르게 */}
          {turn.status === 'ai' && turn.doSay && turn.doAuto ? (
            <p className="t-meta break-keep text-slate-500" data-testid="home-ask-do-auto">
              이렇게 알아들었어요 — “{turn.doSay}” · 결과는 위 한 장
            </p>
          ) : null}
          {turn.status === 'ai' && turn.doSay && !turn.doAuto && last && onDo ? (
            <button
              type="button"
              onClick={() => onDo(turn.doSay ?? '')}
              className="tap t-sub inline-flex min-h-11 max-w-full items-center gap-1.5 self-start rounded-(--radius-control) border border-brand-600 bg-white px-3.5 text-left font-semibold break-keep text-brand-700 hover:bg-brand-50"
              data-testid="home-ask-do"
              data-guide="fn-home-do"
            >
              <Play aria-hidden="true" className="size-4 shrink-0" />
              <span className="min-w-0">바로 하기 — {turn.doSay}</span>
            </button>
          ) : null}
          {/* D-902 여러 걸음 — 앞쪽의 읽기만 하는 걸음은 이미 한 장씩 나왔고, 쓰는 일부터는 차례대로 한 번씩 누르게(누른 걸음은 사라진다) */}
          {turn.status === 'ai' && turn.doShown?.length ? (
            <p className="t-meta break-keep text-slate-500" data-testid="home-ask-do-auto">
              이렇게 알아들었어요 — {turn.doShown.map((x) => `“${x}”`).join(' · ')} · 결과는 위{turn.doSteps?.length ? ' · 나머지는 차례대로 눌러 주세요' : ''}
            </p>
          ) : null}
          {turn.status === 'ai' && last && onDoStep && (turn.doSteps ?? []).some((_, i) => !(turn.doDone ?? []).includes(i)) ? (
            <div className="flex flex-col items-start gap-1.5" data-testid="home-ask-do-steps">
              {(turn.doSteps ?? []).map((say, i) => ({ say, i })).filter((x) => !(turn.doDone ?? []).includes(x.i)).map((x, k) => (
                <button
                  key={x.i}
                  type="button"
                  onClick={() => onDoStep(x.i, x.say)}
                  className={`tap t-sub inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-(--radius-control) border bg-white px-3.5 text-left font-semibold break-keep ${k === 0 ? 'border-brand-600 text-brand-700 hover:bg-brand-50' : 'border-slate-200 text-slate-700 hover:bg-slate-50'}`}
                  data-testid="home-ask-do"
                  data-step={x.i + 1}
                  data-guide="fn-home-do"
                >
                  <Play aria-hidden="true" className="size-4 shrink-0" />
                  <span className="min-w-0">
                    바로 하기{(turn.doSteps?.length ?? 0) > 1 ? ` ${x.i + 1}` : ''} — {x.say}
                  </span>
                </button>
              ))}
            </div>
          ) : null}
          <BasisLine basis={turn.basis} testId="home-ask-basis" />
          {turn.remembered ? (
            <p className="t-meta flex items-center gap-1 text-slate-600" data-testid="home-ask-remembered">
              <Brain aria-hidden="true" className="size-3.5 shrink-0 text-violet-600" />
              <span className="min-w-0 truncate">기억했어요 — AI 비서 기억 창고 · {turn.remembered}</span>
            </p>
          ) : null}
          {a.items.length > 0 && (
            <ol className="flex flex-col divide-y divide-slate-100 rounded-(--radius-control) border border-slate-200">
              {a.items.map((it, i) => (
                <li key={i} className="flex flex-col gap-1 px-3.5 py-2.5" data-testid="home-ask-item">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <span className="t-body font-semibold break-keep text-slate-900">{it.title}</span>
                    {it.amount && <span className="t-sub font-semibold text-brand-700 tabular-nums">{it.amount}</span>}
                    {it.ref && turn.links?.[it.ref] && (
                      <Link to={turn.links[it.ref]} className="tap t-sub ml-auto inline-flex items-center font-semibold text-brand-700 hover:underline" data-testid="home-ask-ref">
                        열기 <ChevronRight aria-hidden="true" className="size-4" />
                      </Link>
                    )}
                  </div>
                  {it.detail && <p className="t-sub break-keep text-slate-600">{it.detail}</p>}
                  {it.outline && it.outline.length > 0 && (
                    <ul className="t-sub flex list-disc flex-col gap-0.5 pl-5 text-slate-700">
                      {it.outline.map((o, k) => (
                        <li key={k} className="break-keep">{o}</li>
                      ))}
                    </ul>
                  )}
                  {it.body && <p className="t-body rounded-[8px] border border-slate-200 bg-white px-3 py-2 break-keep whitespace-pre-wrap text-slate-800">{it.body}</p>}
                  {/* D-499 한 번에 — 받아 올 서류는 대표님께 보낼 요청 문구로, 말할 글은 그대로 복사 */}
                  {(isDocListItem(it.title, it.outline) || it.body) && (
                    <div className="flex flex-wrap gap-1.5">
                      {isDocListItem(it.title, it.outline) && (
                        <Button size="sm" variant="secondary" onClick={() => void copyText(docRequestText(company, it.outline ?? []), '서류 요청 문구를 복사했어요 — 카톡에 붙여 넣으세요')} data-testid="home-ask-docreq">
                          <Copy aria-hidden="true" className="size-4" /> 서류 요청 문구 복사
                        </Button>
                      )}
                      {it.body && (
                        <Button size="sm" variant="ghost" onClick={() => void copyText(it.body ?? '', '복사했어요')} data-testid="home-ask-body-copy">
                          <Copy aria-hidden="true" className="size-4" /> 이 글 복사
                        </Button>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ol>
          )}
          {a.next && a.next.length > 0 && (
            <div className="flex flex-col gap-1">
              <span className="t-meta font-semibold text-slate-500">다음에 할 일</span>
              <ul className="t-sub flex flex-col gap-0.5 text-slate-700">
                {a.next.map((n, k) => {
                  const done = turn.todoDone?.includes(k)
                  return (
                    <li key={k} className="flex items-start gap-1.5 break-keep" data-testid="home-ask-next">
                      <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-slate-400" />
                      <span className="min-w-0 flex-1">{n}</span>
                      <button type="button" disabled={done} onClick={() => void addTodo(n, k)} className={`tap t-meta shrink-0 rounded-full border px-2.5 py-1 font-semibold ${done ? 'border-slate-200 text-slate-400' : 'border-slate-300 bg-white text-brand-700 hover:bg-slate-50'}`} data-testid="home-ask-todo">
                        {done ? '할 일에 넣음' : '할 일로'}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
          {a.caution && <p className="t-sub break-keep text-danger-700">{a.caution}</p>}
          {turn.cut && <CutLine testId="home-ask-cut" />}
          {turn.talk && (turn.talk.answers.length > 0 || (turn.talk.numbers?.length ?? 0) > 0 || !!turn.talk.next) && (
            // D-502~D-504 질문에서 읽은 업체 사정 · 숫자 · 다음 약속 — 한 번 누르면 업체에 남는다(최종 확인 · 업무 일기 메모와 같은 카드)
            <TalkCard
              company={turn.talk.company}
              answers={turn.talk.answers}
              numbers={turn.talk.numbers}
              next={turn.talk.next}
              changes={turn.talk.changes}
              saved={!!turn.talk.saved}
              savedText={turn.talk.memoLeft ? `${turn.talk.company}에 기록했어요 — 들은 말은 업무 일기에 아직 못 남겼어요` : `${turn.talk.company}에 기록했어요 — 회사 정보 · 상황 예시 · 다음 할 일에 들어가고, 들은 말은 업무 일기에 상담 메모로 남겼어요`}
              busy={talkBusy}
              onRecord={
                onRecordTalk &&
                (async () => {
                  const tk = turn.talk
                  if (!tk || talkBusy) return
                  setTalkBusy(true)
                  const ok = await onRecordTalk(tk.clientId, tk.answers, tk.numbers ?? [], tk.next).catch(() => false)
                  setTalkBusy(false)
                  if (ok) {
                    // D-504 들은 말 그대로 업무 일기에 '상담 메모'(언제 무엇을 들었나 — 고객에게는 안 보임) · D-1022 못 남겼으면 그렇다고 하고 다시 남길 수 있게
                    const leaveMemo = async (): Promise<boolean> => {
                      try {
                        await createJournalEntry(auth?.currentWorkspaceId ?? null, auth?.session?.user.id ?? null, { entryType: 'note', entryDate: todayLocalDate(), content: `상담 메모 — ${turn.q}`, clientId: tk.clientId })
                        markTalkSaved(turn.id)
                        onRecorded?.()
                        return true
                      } catch {
                        markTalkSaved(turn.id, true)
                        return false
                      }
                    }
                    const again = () => void leaveMemo().then((done) => (done ? showToast('업무 일기에 상담 메모로 남겼어요') : showToast('아직 못 남겼어요 — 잠시 뒤 다시', { label: '다시 남기기', onClick: again })))
                    if (await leaveMemo()) showToast(`${tk.company}에 기록했어요 — 상황 예시를 다시 맞췄어요`)
                    else showToast(`${tk.company}에는 기록했는데 들은 말은 업무 일기에 못 남겼어요`, { label: '다시 남기기', onClick: again })
                  }
                })
              }
            />
          )}
          {turn.plans && turn.plans.length > 0 && (
            // D-501 고도화 목표 3 — 이 업체에 맞는 상황 예시를 한 번 누르면 그 업체 숫자로 모듈이 열려 바로 결과
            <div className="flex flex-col gap-1" data-testid="home-ask-plans">
              <span className="t-meta inline-flex items-center gap-1 font-semibold text-slate-500">
                <Calculator aria-hidden="true" className="size-3.5" />
                상황 예시로 바로 설계{names[0] ? ` — 누르면 ${names[0].name} 숫자로` : ''}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {turn.plans.map((p) => (
                  <Link key={p.id} to={p.path} title={p.headline} className="tap t-meta inline-flex max-w-full min-w-0 items-center gap-1 rounded-full border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:border-brand-300 hover:bg-slate-50" data-testid="home-ask-plan" data-module={p.module}>
                    {p.tag && <span className="shrink-0 text-brand-700" data-testid="home-ask-plan-tag">{p.tag === 'talk' ? '방금 말한 것' : '가정'}</span>}
                    <span className="shrink-0 text-slate-500">{p.moduleLabel}</span>
                    <span className="min-w-0 truncate">{p.title}</span>
                    {p.amount && <span className="shrink-0 text-brand-700">{p.amount}</span>}
                    <ArrowRight aria-hidden="true" className="size-3.5 shrink-0 text-slate-400" />
                  </Link>
                ))}
              </div>
            </div>
          )}
          {turn.docs && (
            // D-498 아직 저장 전 서류 — 한 번 누르면 서류함 · 새 업체 등록으로(저장 · 분류 · 분석은 원래 화면이)
            <div className="flex flex-col gap-1.5 rounded-(--radius-control) border border-slate-200 bg-white px-3.5 py-2.5" data-testid="home-ask-docsave">
              {turn.docs.saved ? (
                <p className="t-sub inline-flex items-center gap-1.5 font-semibold text-slate-600">
                  <Check aria-hidden="true" className="size-4 text-success-700" />
                  {turn.docs.saved === 'client' ? '서류함으로 넘겼어요 — 그 업체 화면에서 저장 · 분석까지 했어요' : '새 업체 등록 창으로 넘겼어요'}
                </p>
              ) : files.length > 0 ? (
                <>
                  <p className="t-sub break-keep text-slate-600">
                    올린 서류는 아직 저장 전이에요{turn.docs.company?.name ? ` — ${turn.docs.company.name}${turn.docs.company.clientId ? '' : '(등록 안 된 업체)'}` : ''}. 누르면 서류함에 넣고 회사 정보 · 판정까지 저장해요.
                  </p>
                  <Button size="sm" variant="primary" className="self-start" onClick={saveDocs} data-testid="home-ask-docsave-go" data-target={turn.docs.company?.clientId ? 'client' : 'new'}>
                    <FileUp aria-hidden="true" className="size-4" />
                    {turn.docs.company?.clientId ? `${turn.docs.company.name} 서류함에 넣기` : turn.docs.company?.name ? `새 업체로 등록 — ${turn.docs.company.name}` : '새 업체로 등록'}
                  </Button>
                </>
              ) : (
                <p className="t-sub break-keep text-slate-500">올린 파일은 저장 전이라 새로 고치면 사라져요 — 저장하려면 서류를 다시 올려 주세요.</p>
              )}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-1.5" data-testid="home-ask-rate">
            <IconBtn label="좋아요" on={turn.rated === 'up'} disabled={!!turn.rated} onClick={() => { rateTurn(turn.id, { up: true }); showToast('좋은 답으로 기억했어요 — 다음 답에 참고해요') }} testid="home-ask-up">
              <ThumbsUp aria-hidden="true" className="size-4" />
            </IconBtn>
            <IconBtn label="아쉬워요" on={turn.rated === 'down' || why} disabled={!!turn.rated} onClick={() => setWhy((v) => !v)} testid="home-ask-down">
              <ThumbsDown aria-hidden="true" className="size-4" />
            </IconBtn>
            <IconBtn label="답 복사" onClick={() => void copy()} testid="home-ask-copy">
              <Copy aria-hidden="true" className="size-4" />
            </IconBtn>
            {canContinue ? (
              <button type="button" onClick={continueInAssistant} className="tap t-meta inline-flex min-h-9 items-center gap-1 rounded-full px-2.5 font-semibold text-slate-600 hover:bg-slate-100" data-testid="home-ask-continue">
                <MessageSquareText aria-hidden="true" className="size-4" />
                AI 비서에서 이어서
              </button>
            ) : null}
            {why && !turn.rated && (
              <span className="flex flex-wrap items-center gap-1" data-testid="home-ask-reasons">
                {DOWN_REASONS.map((r) => (
                  <button key={r.key} type="button" onClick={() => { rateTurn(turn.id, { up: false, reason: r.key }); setWhy(false); showToast('다음 답부터 고쳐서 답해요') }} className="tap t-meta rounded-full border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50" data-testid="home-ask-reason" data-reason={r.key}>
                    {r.label}
                  </button>
                ))}
              </span>
            )}
          </div>
        </div>
        </BotRow>
      ) : null}
    </article>
  )
}

function IconBtn({ label, on = false, disabled = false, onClick, testid, children }: { label: string; on?: boolean; disabled?: boolean; onClick: () => void; testid: string; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} aria-pressed={on} disabled={disabled && !on} onClick={onClick} className={`tap flex size-9 items-center justify-center rounded-full ${on ? 'text-brand-700' : 'text-slate-500 hover:bg-slate-100'} disabled:opacity-40`} data-testid={testid}>
      {children}
    </button>
  )
}
