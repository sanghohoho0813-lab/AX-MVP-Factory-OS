/**
 * D-273 마케팅 · 브랜딩 › 스레드 — 대표 "쓰레드는 원래 없던 부분이라 기능을 잘 만들어 달라".
 * 대표가 준 스레드 실측 공식(틀 23가지 · 첫 줄 · 끝 · 쓰는 순서 · 4주 운영안 · 하루 10분)을 그대로 화면으로.
 *  ① 오늘 쓸 글   원하는 반응 → 틀 → 소재 · 태그 → [AI로 글 3개 쓰기] 또는 [예시 · 빈 틀로 시작] → 고치며 규칙 검사(규칙 계산) → 복사 · 저장 · 올렸어요
 *  ② 기록표       올린 뒤 조회 · 좋아요 · 답글 · 리포스트 · 공유 · 문의 → 점수(좋아요 + 답글×3 + 리포스트×2 + 공유×3) · 틀별 평균 = 우리 계정에서 되는 틀
 *  ③ 틀 23가지    뼈대 · 왜 되나 · 우리가 쓰면 · 예시 · 첫 줄 10가지 · 끝 11가지
 *  ④ 하루 10분    오늘 할 일 체크 · 태그 검색 열기 · 전문가 답글 틀 · 요일 계획
 * 대표 전용(마케팅 · 브랜딩 모듈 · 팀장에게 안 보임). 저장은 기존 모듈 기록(marketing / threads).
 */
import { useBrandProfile } from '../../services/brandProfile'
import { leadsByPost, leadsOfPost, plainTopic, withAutoInquiries, type PostLeads } from '../../services/marketing/postLeads'
import { listClients } from '../../services/clientOpsService'
import { generateId } from '../../storage/localStore'
import { addRoute, ownReply, replyHasRoute } from '../../services/marketing/endingUse'
import { pickOpen, savesAsNew } from './openSaved'
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DraftSyncLine, useDraftSync } from './useDraftSync'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AtSign, BookOpen, CalendarCheck, CheckCircle2, ClipboardCopy, Download, ExternalLink, FilePlus2, Heart, Lightbulb, MessageCircle, NotebookPen, RefreshCw, Save, Send, Share2, SlidersHorizontal, TriangleAlert, UserPlus } from 'lucide-react'
import { PageHeader } from '../../components/ui/PageHeader'
import { Button } from '../../components/ui/Button'
import { Badge, MetricTile, Surface } from '../../components/ui/primitives'
import { useToast } from '../../components/ui/toastContext'
import { downloadText } from '../../components/consulting/studioParts'
import { copyText } from '../../lib/copyText'
import { WorkspaceScope } from '../../components/workspace/WorkspaceScope'
import { useViewingPilot } from '../../auth/osAccess'
import { useMarketingAiOn } from '../../auth/ownerAiAccess'
import { MarketingTabs } from '../../tools/marketing/MarketingTabs'
import { CaseClientTag, useClientCase } from './ClientCase'
import { BigChoices, DeleteTwice, FactsBox, HoverTip, InnerTabs, LintList, RewriteTable, ShareKit, StatInputs, StepTitle, TipBody, ToneSection, chip } from './snsParts'
import { TONES, scrollAndFlash, toneChip, type Tone } from './snsTone'
import { QuickStart } from './QuickStart'
import { useMyTopics } from './useMyTopics'
import { FirstLineMaker } from './FirstLineMaker'
import { PostingHowTo } from './PostingHowTo'
import { Fold, HelpHeading, HintTip, openFold, useFold } from '../../components/ui/fold'
import { recommendThread, topicTag } from '../../services/marketing/quickStart'
import { todayLocalDate } from '../../lib/appClock'
import { AssistError, callAssist, type AssistAnswer } from '../../services/aiAssist/client'
import { newRequestId, readChoice } from '../../services/aiAssist/store'
import { useThreadPosts, useWeekRef } from '../../services/marketing/useSnsPosts'
import { isMarketingCustomer, mkText } from '../../services/marketing/persona'
import {
  BEFORE_POST,
  ENDINGS,
  EXPERT_REPLY,
  FIRST_LINES,
  GOALS,
  GOAL_EASY,
  TEMPLATE_EASY,
  NOT_THIS,
  ROUTINE,
  STAT_KEYS,
  THREAD_MAX,
  THREAD_TEMPLATES,
  myTopicTags,
  topicTags,
  cleanTag,
  WEEK_PLAN,
  EMPTY_STATS,
  firstLineOf,
  lintThreadPost,
  parseThreadDrafts,
  postsThisWeek,
  recordsCsv,
  skeletonDraft,
  templateOf,
  templateRecords,
  threadScore,
  threadsContext,
  todayPlan,
  mondayOf,
  WEEK_REF_MAX,
  type WeekRef,
  type WeekRefItem,
  type EndingKind,
  type ThreadDraft,
  type ThreadGoal,
  type ThreadPost,
  type ThreadTemplate,
  type ThreadTemplateKey,
} from '../../services/marketing/threads'
import { josa } from '../../lib/josa'
import { weekBadge } from '../../services/marketing/weekBadge'
import { useRadarPrefs } from '../../services/marketing/useRadarStore'
import { briefOf, type ChannelBrief } from '../../services/marketing/radarStore'
import { briefCores } from '../../services/marketing/brandAngle'
import { withWriteExtras } from '../../services/aiAssist/writeExtras'
import { AiConfirm } from '../../components/ai/AiConfirm'
import { bestFirst, EXTRA_SCORE_KEYS, fixLines, needsPolish, polishedWins, scorePost, type PostScore } from '../../services/marketing/postScore'
import { PostScoreBar } from './PostScoreBar'

// D-646 아래쪽 AI 도우미 판(오른쪽 대화)은 글 쓰는 칸을 그린 뒤에 받는다
const AiAssist = lazy(() => import('../../components/ai/AiAssist').then((m) => ({ default: m.AiAssist })))

type Tab = 'write' | 'records' | 'library' | 'routine'
// D-298 대표 "기록표 · 틀 23가지 · 하루 10분 — 뭘 위한 칸인지 모르겠다" — 칸마다 색 · 마우스를 올리면(휴대폰은 아래 한 줄) 무엇을 하는 곳인지
// D-627 칸 줄 아래 '지금 칸' 한 줄은 짧게(about) — 긴 설명(tip)은 칸에 마우스를 올리면
const TABS: ReadonlyArray<{ key: Tab; label: string; short: string; icon: typeof AtSign; tone: Tone; tip: string; about: string }> = [
  { key: 'write', label: '오늘 쓸 글', short: '쓰기', icon: NotebookPen, tone: 'rose', tip: '주제만 고르면 스레드 글을 써 주는 곳이에요. 고치고 복사해서 올려요.', about: '주제만 고르면 글을 써 줘요.' },
  { key: 'records', label: '기록표', short: '기록표', icon: CalendarCheck, tone: 'emerald', tip: '올린 글의 조회 · 좋아요 숫자를 적는 곳이에요. 어떤 틀이 잘 되는지 숫자로 알려 줘요.', about: '올린 글의 숫자를 적는 곳이에요.' },
  { key: 'library', label: '틀 23가지', short: '글 틀', icon: BookOpen, tone: 'violet', tip: '잘 된 글의 모양 23가지를 모은 설명서예요. 틀 = 글을 쓰는 순서예요.', about: '잘 된 글의 모양 23가지예요.' },
  { key: 'routine', label: '하루 10분', short: '매일', icon: CheckCircle2, tone: 'amber', tip: '매일 10분 할 일 체크표예요 — 글 쓰기 · 답글 달기 · 월요일 · 금요일 할 일.', about: '매일 10분 할 일 체크표예요.' },
]

/** D-298 원하는 반응마다 색 · 그림 — 틀 번호 딱지도 그 틀의 첫 반응 색 */
const GOAL_TONE: Readonly<Record<ThreadGoal, Tone>> = { reply: 'sky', share: 'emerald', follow: 'violet', like: 'rose' }
const GOAL_ICON = { reply: MessageCircle, share: Share2, follow: UserPlus, like: Heart } as const
const GOAL_CHOICES = GOALS.map((g) => ({ ...g, tone: GOAL_TONE[g.key], tip: GOAL_EASY[g.key], icon: GOAL_ICON[g.key] }))
/**
 * 틀 색 = 그 틀이 잘 되는 반응 색. D-299 대표 "반응을 고르면 틀이 색별로 나뉘는데 가끔 하나씩 다른 색이 섞여 있다" —
 * 두 반응에 다 좋은 틀(I 판 깔기 = 답글 · 팔로워)은 예전엔 첫 반응 색만 보였다. 지금 고른 반응이 그 틀에 맞으면 그 반응 색으로 칠한다.
 */
const toneOfTemplate = (t: ThreadTemplate, ctx: ThreadGoal | '' = ''): Tone => (ctx && t.goals.includes(ctx) ? GOAL_TONE[ctx] : (GOAL_TONE[t.goals[0]] ?? 'slate'))
const GOAL_SHORT: Readonly<Record<ThreadGoal, string>> = { reply: '답글', share: '공유', follow: '팔로워', like: '공감' }

/** 이 틀이 잘 되는 반응 — 색 딱지(두 반응에 다 좋으면 두 개) */
function GoalTags({ t, dots = false }: { t: ThreadTemplate; dots?: boolean }) {
  if (dots)
    return (
      <span className="inline-flex shrink-0 items-center gap-0.5" aria-label={`잘 되는 반응: ${t.goals.map((g) => GOAL_SHORT[g]).join(' · ')}`} data-testid="thr-goaldots">
        {t.goals.map((g) => (
          <span key={g} aria-hidden="true" className={`inline-block size-2 rounded-full ${TONES[GOAL_TONE[g]].bar}`} />
        ))}
      </span>
    )
  return (
    <span className="flex flex-wrap items-center gap-1" data-testid="thr-goaltags">
      {t.goals.map((g) => (
        <span key={g} className={`t-meta inline-flex items-center gap-1 rounded-full border px-1.5 py-px font-semibold ${TONES[GOAL_TONE[g]].line} ${TONES[GOAL_TONE[g]].soft} ${TONES[GOAL_TONE[g]].ink}`}>
          <span aria-hidden="true" className={`inline-block size-1.5 rounded-full ${TONES[GOAL_TONE[g]].bar}`} />
          {GOAL_SHORT[g]}
        </span>
      ))}
    </span>
  )
}

/** AI 가 다른 틀로 썼을 때 원하는 반응도 그 틀에 맞춘다 — [형식 바꾸기] 를 열면 그 틀이 골라져 보이게(반응 목록에 없는 틀이면 아무것도 안 골라져 보였다) */
function goalFor(k: ThreadTemplateKey, g: ThreadGoal | ''): ThreadGoal | '' {
  const t = templateOf(k)
  if (!t) return g
  return g && t.goals.includes(g) ? g : t.goals[0]
}

/** 틀 설명(마우스를 올리면 · ? 를 누르면) — 쉽게 말하면 · 예시 */
function templateTip(t: ThreadTemplate): string {
  const e = TEMPLATE_EASY[t.key]
  return `${t.key} ${t.name}\n${e.plain}\n\n예시\n${e.sample}`
}

/** 글 속 틀 이름 — 색 밑줄 · 마우스를 올리면 뜻 · 예시. D-650 글 칸 이름에는 틀 기호(A~W) 없이 이름만 — '글 — U 밥줄 공개' 의 U 는 처음 보는 사람이 읽을 수 없다 */
function TplName({ k }: { k: ThreadTemplateKey }) {
  const t = templateOf(k)
  if (!t) return <>{k}</>
  const tone = TONES[toneOfTemplate(t)]
  return (
    <HoverTip tip={<TipBody title={t.name} body={TEMPLATE_EASY[t.key].plain} example={TEMPLATE_EASY[t.key].sample} />} testId="thr-tpltip">
      <span className={`cursor-help rounded-md px-1.5 py-0.5 font-semibold underline decoration-dotted underline-offset-2 ${tone.soft} ${tone.ink}`} data-testid="thr-tplname" data-key={t.key}>
        {t.name}
      </span>
    </HoverTip>
  )
}

/** 틀 이름 여러 개 — ' / ' 로 잇기 */
function TplNames({ keys }: { keys: readonly ThreadTemplateKey[] }) {
  return (
    <>
      {keys.map((k, i) => (
        <span key={k}>
          {i > 0 && <span className="text-slate-400"> / </span>}
          <TplName k={k} />
        </span>
      ))}
    </>
  )
}
const tabOf = (raw: string | null): Tab => (TABS.some((t) => t.key === raw) ? (raw as Tab) : 'write')

interface Draft {
  id?: string
  goal: ThreadGoal | ''
  template: ThreadTemplateKey | ''
  topic: string
  tag: string
  facts: string
  reference: string
  body: string
  selfComment: string
  checks: string[]
  source: ThreadPost['source']
  /** MUX-2 형식을 누가 정했나 — 'rec' 추천 · 'hand' 직접 고름(추천이 덮지 않음) */
  formatBy?: 'rec' | 'hand'
  /** D-746 누구 일인지(넣은 고객 사례의 업체) — AI 일 · 저장한 글에 그 업체 꼬리표 */
  clientId?: string
}
const EMPTY_DRAFT: Draft = { goal: '', template: '', topic: '', tag: '', facts: '', reference: '', body: '', selfComment: '', checks: [], source: 'hand' }

/** 아직 저장 안 한 글 — 이 브라우저에만(새로고침 · 저장 실패에도 적은 것이 남게) */
const DRAFT_KEY = 'mirae.threads.draft.v1'
/** 저장된 글 모양 다듬기 — 이 기기 · 클라우드(D-513) 같은 규칙 · 참고 글(남의 글)은 남기지 않는다 */
function cleanDraft(raw: unknown): Draft {
  const v = raw && typeof raw === 'object' ? (raw as Partial<Draft>) : null
  if (!v) return EMPTY_DRAFT
  return { ...EMPTY_DRAFT, ...v, reference: '', checks: Array.isArray(v.checks) ? v.checks.filter((x) => typeof x === 'string') : [] }
}
function readDraft(): Draft {
  try {
    return cleanDraft(JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null'))
  } catch {
    // 못 읽으면 빈 글
  }
  return EMPTY_DRAFT
}
const draftEmpty = (d: Draft) => !d.body.trim() && !d.topic.trim() && !d.selfComment.trim() && !d.facts.trim()
function writeDraft(d: Draft): void {
  try {
    // 참고 글(남의 글)은 남기지 않는다
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...d, reference: '' }))
  } catch {
    // 저장 공간이 없으면 이번 접속 동안만
  }
}

export default function ThreadsPage() {
  return <WorkspaceScope>{(ctx) => <Threads workspaceId={ctx.workspaceId} />}</WorkspaceScope>
}

function Threads({ workspaceId }: { workspaceId: string | null }) {
  const readOnly = useViewingPilot() !== null
  // SAAS-2 고객도 서버가 마케팅을 열었으면(사용량 장부로 셈) AI 를 쓴다 — 대표 판정은 그대로
  // D-614 대표가 팀장 화면으로 볼 때도 AI 단추는 팀장 화면 그대로(답은 글 칸에만 · 저장은 위 readOnly 가 막음)
  const aiOk = useMarketingAiOn()
  const store = useThreadPosts(workspaceId, readOnly)
  const week = useWeekRef(workspaceId, readOnly)
  // D-558 내 채널 설계 기준(본업 · 확인된 사실 · 말 원칙) — AI 완성 글 자료 · 내 태그(본업)에
  const { prefs, loaded: prefsLoaded } = useRadarPrefs(workspaceId, readOnly)
  const brief = useMemo(() => briefOf(prefs), [prefs])
  const [params, setParams] = useSearchParams()
  const tab = tabOf(params.get('tab'))
  const go = (t: Tab) => {
    const next = new URLSearchParams(params)
    if (t === 'write') next.delete('tab')
    else next.set('tab', t)
    setParams(next)
  }
  // D-274 다른 채널에서 '같은 소재로' 를 누르고 왔으면 소재를 채운다(주소의 topic 은 한 번 쓰고 지운다)
  const [draft, setDraftState] = useState<Draft>(() => {
    const d = readDraft()
    const t = params.get('topic')?.slice(0, 200)
    if (!t) return d
    // MUX-2 주제를 들고 왔으면 형식도 그 주제에 맞춰 추천(이번 주 잘 된 틀은 읽은 뒤 화면이 다시 맞춘다)
    const r = recommendThread({ topic: t })
    return { ...d, topic: t, goal: r.goal, template: r.template, tag: r.tag || d.tag, formatBy: 'rec' }
  })
  // D-680 업체 화면 [이 업체 사례로 글 쓰기] 로 왔으면(case=업체) 그 업체로 사례 판을 연다 — 주소 값은 한 번 쓰고 지운다
  const [caseFor, setCaseFor] = useState(() => params.get('case'))
  // 한 번 열었으면 잊는다 — 탭(기록표 · 글 틀)을 다녀와도 판이 다시 뜨지 않게
  const caseUsed = useCallback(() => setCaseFor(null), [])
  useEffect(() => {
    if (!params.get('topic') && !params.get('case')) return
    const next = new URLSearchParams(params)
    next.delete('topic')
    next.delete('case')
    setParams(next, { replace: true })
  }, [params, setParams])
  const mine = useMyTopics(workspaceId, todayLocalDate(), prefs, prefsLoaded, draft.topic)
  const setDraft = (fn: (d: Draft) => Draft) =>
    setDraftState((d) => {
      const n = fn(d)
      writeDraft(n)
      return n
    })
  // D-513 다른 기기에서 이어 쓰기 — 주소로 주제 · 글을 들고 왔으면 클라우드 글로 바꾸지 않는다 · 참고 글은 올리지 않는다
  const [openedWith] = useState(() => !!(params.get('topic') || params.get('open') || params.get('case')))
  const syncDraft = useMemo(() => ({ ...draft, reference: '' }), [draft])
  const sync = useDraftSync<Draft>({ kind: 'threads', workspaceId, readOnly, draft: syncDraft, replace: (d) => setDraft(() => d), blocked: openedWith, empty: draftEmpty, clean: cleanDraft })
  const ending = useBrandProfile().profile.ending
  // 아직 안 올린 글(1주일치로 받아 둔 글 등)은 여는 순간 '본인 댓글' 에 연락 받는 길을 채워 둔다 — 올린 글은 그대로
  const draftOf = (p: ThreadPost): Draft => ({ ...EMPTY_DRAFT, id: p.id, goal: p.goal, template: p.template, topic: p.topic, tag: p.tag, body: p.body, selfComment: p.status === 'draft' ? ownReply(p.selfComment, ending, p.id) : p.selfComment, checks: p.checks, source: p.source, ...(p.clientId ? { clientId: p.clientId } : {}) })
  /**
   * D-630 📐 들어오면 1단계(무엇에 대해 쓸까요?)만 — 2단계(글 칸 · 규칙 검사)는 이번 방문에서 글을 열었을 때만 그린다
   * (AI 완성 글 · 직접 쓰기 · 이어서 쓰기 · 기록표 · 내 콘텐츠에서 연 글). 쓰던 글이 남아 있어도 들어올 때는 한 줄 [이어서 쓰기] 로.
   * 탭(기록표 · 글 틀)을 오가도 그대로 두려고 여기(부모)에 둔다.
   */
  const [editing, setEditing] = useState(false)
  const textOf = (x: { body: string; selfComment: string }) => [x.body.trim(), x.selfComment.trim()].filter(Boolean).join('\n')
  const pickFor = (p: ThreadPost) => {
    const mineSaved = draft.id ? store.posts.find((x) => x.id === draft.id) : undefined
    // 저절로 채운 '본인 댓글' 은 고친 것이 아니다
    const kept = mineSaved ? [textOf(mineSaved), textOf(draftOf(mineSaved))] : null
    return pickOpen({ draft: { id: draft.id, text: textOf(draft) }, draftSaved: kept ? (kept.includes(textOf(draft)) ? textOf(draft) : kept[0]) : null, next: { id: p.id, text: textOf(draftOf(p)) }, word: '글' })
  }
  const openPost = (p: ThreadPost) => {
    const pick = pickFor(p)
    if (pick === 'stay') return
    if (pick === 'saved') setDraft(() => draftOf(p))
    setEditing(true)
    go('write')
  }
  /** D-1047 [비슷한 글 쓰기] — 같은 주제를 들고 1단계로. 저장 안 한 글이 남아 있으면 그 글은 그대로 둔다 */
  const writeAgain = (topic: string) => {
    const saved = draft.id ? store.posts.find((x) => x.id === draft.id) : undefined
    const kept = !textOf(draft) || (!!saved && [textOf(saved), textOf(draftOf(saved))].includes(textOf(draft)))
    const r = recommendThread({ topic })
    setDraft((d) => ({ ...(kept ? EMPTY_DRAFT : d), topic, goal: r.goal, template: r.template, tag: r.tag || (kept ? '' : d.tag), formatBy: 'rec' }))
    setEditing(false)
    go('write')
  }
  // D-355 내 콘텐츠 '만든 것 한눈에' 에서 누르고 왔으면(?open=) 그 글을 글 칸에 — 쓰던 다른 글이 있으면 묻고 · 못 찾으면 기록표로 · 주소의 open 은 한 번 쓰고 지운다
  const openId = params.get('open')
  useEffect(() => {
    if (!openId || !store.loaded) return
    const p = store.posts.find((x) => x.id === openId)
    const next = new URLSearchParams(params)
    next.delete('open')
    if (p) {
      next.delete('tab')
      if (pickFor(p) === 'saved') setDraft(() => draftOf(p))
      // D-630 글을 들고 온 길(내 콘텐츠 · 지난번 하던 것) — 글 칸을 연 채로
      setEditing(true)
    } else next.set('tab', 'records')
    setParams(next, { replace: true })
  }, [openId, store.loaded]) // eslint-disable-line react-hooks/exhaustive-deps
  const pickTemplate = (t: ThreadTemplate) => {
    // D-1074 직접 고른 틀 — 주제를 나중에 골라도 추천으로 바꾸지 않는다
    setDraft((d) => ({ ...d, template: t.key, goal: d.goal && t.goals.includes(d.goal) ? d.goal : t.goals[0], formatBy: 'hand' }))
    go('write')
  }

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-5" data-testid="thr-page">
      <PageHeader
        title="마케팅 · 브랜딩"
        showOnPhone
        descriptionAsHint
        description="스레드 글을 검증된 방법대로 씁니다 — 원하는 반응을 고르면 맞는 틀이 나오고, 쓰는 동안 500자 · 첫 줄 · 끝 · 본문 판매 · 보장 문구를 규칙으로 바로 확인합니다(규칙 계산). 올린 뒤 숫자를 적으면 우리 계정에서 되는 틀이 숫자로 나옵니다."
      />
      <MarketingTabs active="threads" />
      <InnerTabs tabs={TABS} value={tab} onPick={go} label="스레드" testPrefix="thr" />
      {store.failed && (
        <div role="alert" className="flex flex-wrap items-center gap-2 rounded-(--radius-control) border border-slate-200 bg-white px-3 py-2" data-testid="thr-failed">
          <p className="t-sub min-w-[12rem] flex-1 break-keep text-warning-700">스레드 기록을 읽지 못했습니다. 적어 둔 글은 이 화면에 그대로 있고, 다시 읽기 전에는 저장하지 않습니다.</p>
          <Button size="sm" variant="secondary" onClick={() => void store.reload()} data-testid="thr-retry">
            <RefreshCw aria-hidden="true" className="size-4" /> 다시 읽기
          </Button>
        </div>
      )}
      {readOnly && <p className="t-sub rounded-(--radius-control) bg-slate-50 px-3 py-2 text-slate-600" data-testid="mk-viewas-note">팀장 화면을 보는 중에는 저장하지 않습니다 — AI 단추는 팀장님 화면 그대로 눌러 볼 수 있어요(회사마다 가장 싼 모델 · 답은 글 칸에만).</p>}
      {tab === 'write' && <DraftSyncLine sync={sync} testPrefix="thr" />}
      {tab === 'write' && <WritePanel mine={mine} caseFor={caseFor} onCaseUsed={caseUsed} draft={draft} setDraft={setDraft} editing={editing} setEditing={setEditing} store={store} weekRef={week.ref} brief={brief} aiOk={aiOk} readOnly={readOnly} onRecords={() => go('records')} onLibrary={() => go('library')} onRoutine={() => go('routine')} />}
      {tab === 'records' && <RecordsPanel store={store} workspaceId={workspaceId} readOnly={readOnly} onOpen={openPost} onAgain={writeAgain} />}
      {tab === 'library' && <LibraryPanel onUse={pickTemplate} />}
      {tab === 'routine' && <RoutinePanel week={week} readOnly={readOnly} onWrite={() => go('write')} onRecords={() => go('records')} />}
    </div>
  )
}

type Store = ReturnType<typeof useThreadPosts>

/* ------------------------------------------------------------------ */
/* ① 오늘 쓸 글                                                         */
/* ------------------------------------------------------------------ */

function WritePanel({ mine, caseFor, onCaseUsed, draft, setDraft, editing, setEditing, store, weekRef, brief, aiOk, readOnly, onRecords, onLibrary, onRoutine }: { /** D-1024 내 고객의 관심 주제 · 내 분야 먼저 */ mine: ReturnType<typeof useMyTopics>; /** D-680 주소 case=업체 — 그 업체로 사례 판을 연다 */ caseFor: string | null; onCaseUsed: () => void; draft: Draft; setDraft: (fn: (d: Draft) => Draft) => void; /** D-630 이번 방문에서 글 칸(2단계)을 열었나 */ editing: boolean; setEditing: (on: boolean) => void; store: Store; weekRef: WeekRef | null; brief: ChannelBrief; aiOk: boolean; readOnly: boolean; onRecords: () => void; onLibrary: () => void; onRoutine: () => void }) {
  const { showToast } = useToast()
  const navigate = useNavigate()
  const today = todayLocalDate()
  const plan = todayPlan(today)
  const goal = GOALS.find((g) => g.key === draft.goal)
  const picks = (goal?.picks ?? (plan ? plan.picks : ['P', 'B', 'T', 'U', 'Q', 'E'])).map((k) => templateOf(k)).filter((t): t is ThreadTemplate => !!t)
  const tpl = draft.template ? templateOf(draft.template) : undefined
  const hotKeys = new Set((weekRef?.items ?? []).map((x) => x.template))
  const [ai, setAi] = useState<{ busy: boolean; error: string; drafts: ThreadDraft[] }>({ busy: false, error: '', drafts: [] })
  // D-741 AI 가 쓰는 동안 안마다 지금까지 쓴 글(다 쓰면 예전처럼 1안이 글 칸에)
  const [live, setLive] = useState<string[]>([])
  // D-559 [AI로 고칠 곳만 고쳐 쓰기] — 고친 글(fixed)이 글 칸에 그대로 있는 동안만 [고치기 전으로](before)
  // D-560 직접 [완성 글 쓰기] 를 누르면 새 1안이 글 칸에 — 예전 글은 같은 [되돌리기] 로(why = 'new')
  // D-561 auto = [완성 글 쓰기] 뒤 90점이 안 돼 자동으로 한 번 더 다듬는 중
  const [fix, setFix] = useState<{ busy: boolean; error: string; before: string; fixed: string; why?: 'fix' | 'new'; auto?: boolean }>({ busy: false, error: '', before: '', fixed: '' })
  const [saving, setSaving] = useState(false)
  // D-558 더 바라는 점 한 줄(이 화면에만 · AI 에 [자료 · 요청] 으로)
  const [request, setRequest] = useState('')
  // D-558 내 태그 — 내가 쓴 글의 태그 · 내 본업(채널 설계 기준) · 모자라면 기본(계정마다 다름 · 고른 태그는 목록에 없으면 앞에)
  const baseTags = useMemo(() => myTopicTags({ used: [...store.posts].sort((a, b) => b.savedAt.localeCompare(a.savedAt)).map((p) => p.tag), cores: briefCores(brief).map((c) => c.label) }), [store.posts, brief])
  const myTags = draft.tag && !baseTags.includes(cleanTag(draft.tag)) ? [cleanTag(draft.tag), ...baseTags].slice(0, 9) : baseTags
  const [tagInput, setTagInput] = useState('')
  // D-1024 내 고객 여럿이 고민으로 말한 주제면 그 사실(주제 이름 · 곳 수뿐)도 글에 쓸 수 있게
  const factsSent = [mine.fact, draft.facts].filter(Boolean).join('\n')
  const writeContext = (use: { goal: ThreadGoal | ''; template: ThreadTemplateKey | ''; tag: string }, revise?: { body: string; fixes: readonly string[] }) =>
    withWriteExtras(threadsContext({ goal: use.goal, template: use.template, topic: draft.topic, tag: use.tag, facts: factsSent, reference: draft.reference, recent: store.posts, today, weekRef, myTags }), { brief, request, revise })
  /**
   * D-364 📐 한 단계씩 — 글이 아직 없으면 2단계(글 칸 · 규칙 검사)는 한 줄 + [직접 쓰기].
   * AI · 예시 · 빈 틀 · 기록표에서 연 글이 들어오면 펼치고, 쓰는 동안(글을 다 지워도) 접지 않는다. [모두 펼치기] 면 처음부터 펼침.
   * D-630 대표 "'2 고치기' 부터는 안 보이는 게 낫다" — 2단계는 글을 열기 전에는 아예 그리지 않는다(한 줄도 0 · [직접 쓰기] 는 1단계 큰 단추 옆).
   * 글이 생기면 1단계 바로 아래에 나타나고 그 자리로 내려간다. 쓰던 글이 남아 있어도 들어올 때는 맨 위 한 줄 [이어서 쓰기].
   */
  const [editorAll] = useFold('thr.editor', false)
  const editorOpen = editorAll || editing
  // 2단계가 새로 나타나면(처음 그릴 때는 빼고) 그 자리로 — 글 칸이 화면 아래에 생겨도 바로 보이게
  const wasOpen = useRef(editorOpen)
  useEffect(() => {
    if (editorOpen && !wasOpen.current) scrollAndFlash('thr-editor')
    wasOpen.current = editorOpen
  }, [editorOpen])
  /** D-1047 빈 글 칸에 직접 쓰기 시작할 때도 '본인 댓글' 에 이 글만의 상담 신청 주소 — 비어 있을 때만 */
  const typeBody = (body: string) => {
    const reply = !draft.body.trim() && body.trim() && !draft.selfComment.trim() ? ownReply('', ending, postId()) : ''
    set({ body, ...(reply ? { selfComment: reply } : {}) })
  }
  /** [직접 쓰기] · [이어서 쓰기] — 글 칸을 열고 바로 쓸 수 있게 */
  const openEditor = () => {
    setEditing(true)
    window.setTimeout(() => document.querySelector<HTMLTextAreaElement>('[data-testid="thr-body"]')?.focus({ preventScroll: true }), 80)
  }
  const factsText = `${factsSent}\n${draft.topic}`
  const ending = useBrandProfile().profile.ending
  /** D-1047 글마다 다른 상담 신청 주소 — 저장한 글은 그 글 id, 아직이면 새로 만든 자리표시(주소에 적힌 표시로 되짚는다) */
  const postId = () => {
    const saved = draft.id ? store.posts.find((p) => p.id === draft.id) : undefined
    return saved && saved.status === 'draft' && saved.topic === draft.topic ? saved.id : `new:${generateId()}`
  }
  const lint = useMemo(() => lintThreadPost({ body: draft.body, template: draft.template, tag: draft.tag, selfComment: draft.selfComment, recent: store.posts, id: draft.id, today, facts: factsText }), [draft.body, draft.template, draft.tag, draft.selfComment, draft.id, store.posts, today, factsText])
  // D-559 올리기 전 점수(규칙) — 규칙 검사 줄 + 공통 점검(기계 같은 말 · 긴 문장 · 첫 줄 숫자)
  const score = useMemo(() => scorePost({ kind: 'thread', text: draft.body, lines: lint.lines }), [draft.body, lint])
  const lintShown = useMemo(() => [...lint.lines, ...(score?.items ?? []).filter((x) => EXTRA_SCORE_KEYS.has(x.key)).map((x) => ({ key: x.key, level: x.level, text: x.text }))], [lint, score])
  const set = (part: Partial<Draft>) => setDraft((d) => ({ ...d, ...part }))
  /** D-1041 내 브랜드에 적어 둔 끝인사 — 연락 받는 길이 있으면 본인 댓글로 */
  const bodyNow = useRef(draft.body)
  bodyNow.current = draft.body

  // MUX-2 추천 형식(규칙) — 사람이 직접 고른 틀이 있으면 그것, 없으면 주제 · 오늘 계획 · 이번 주 잘 된 틀로
  const rec = useMemo(() => recommendThread({ topic: draft.topic, today, weekRef }), [draft.topic, today, weekRef])
  const eff = draft.template ? { goal: (draft.goal || templateOf(draft.template)?.goals[0] || rec.goal) as ThreadGoal, template: draft.template } : { goal: rec.goal, template: rec.template }
  const pickTopic = (t: string) => {
    // 칩으로 새 주제를 고르면 형식도 그 주제에 맞춰 다시 추천 — 사람이 직접 고른 틀은 덮지 않는다
    if (draft.formatBy === 'hand' && draft.template) return set({ topic: t, tag: draft.tag || topicTag(t) })
    const r = recommendThread({ topic: t, today, weekRef })
    set({ topic: t, goal: r.goal, template: r.template, tag: r.tag || draft.tag, formatBy: 'rec' })
  }
  // D-680 고객 사례 — 이름을 가린 한 줄을 사실 목록에 · 주제 · 사실 · 글에 내 고객 이름이 있으면 확인 줄
  const cases = useClientCase({
    testPrefix: 'thr',
    today,
    fields: { topic: draft.topic, facts: draft.facts, body: draft.body, selfComment: draft.selfComment },
    onFields: (next) => set(next as Partial<Draft>),
    onInsert: (line, topic, clientId) => {
      const facts = draft.facts.trim() ? `${draft.facts.trim()}\n${line}` : line
      // 주제가 비어 있으면 사례 주제를 넣고 형식도 맞춘다(적어 둔 주제는 그대로) · D-746 이 글은 그 업체 일
      if (draft.topic.trim()) return set({ facts, clientId })
      pickTopic(topic)
      set({ facts, clientId })
    },
    openFor: caseFor,
    onOpened: onCaseUsed,
    readOnly,
  })
  const openFormats = () => {
    // D-627 내 맞춤은 [더 정하기] 안 — 바깥을 먼저 펼친 뒤(그려진 다음) 안쪽을
    openFold('thr.qs.more')
    window.setTimeout(() => {
      openFold('thr.formats')
      scrollAndFlash('thr-choose')
    }, 0)
  }
  const pickGoal = (g: ThreadGoal) => set({ goal: g, template: draft.template && templateOf(draft.template)?.goals.includes(g) ? draft.template : '', formatBy: 'hand' })
  const startBody = (body: string, source: Draft['source'], tag?: string) => {
    if (draft.body.trim() && draft.body.trim() !== body.trim() && !window.confirm('지금 쓰던 글을 이 글로 바꿀까요? (쓰던 글은 사라집니다)')) return false
    // D-1041 연락 받는 길(적어 둔 끝인사)은 본문이 아니라 본인 댓글에 — 비어 있을 때만
    set({ body, source, ...(tag && !draft.tag ? { tag } : {}), checks: [], selfComment: ownReply(draft.selfComment, ending, postId()) })
    setEditing(true)
    document.getElementById('thr-editor')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    return true
  }
  const startSkeleton = () => {
    const t = templateOf(eff.template)
    if (!t) return
    if (!draft.template) set({ goal: eff.goal, template: eff.template, tag: draft.tag || rec.tag, formatBy: 'rec' })
    startBody(skeletonDraft(t, draft.topic), 'hand')
  }

  /**
   * auto — 누른 단추가 [완성 글 쓰기] 면 1안을 글 칸에 바로 넣는다.
   * D-560 대표 "뭐 눌러도 오른쪽 아래 문구만 뜨고 변화가 없다" — 예전에는 글 칸에 글이 있으면 넣지 않아(아래로 내려 보면) 아무 일도 안 일어난 것처럼 보였다.
   * 이제 누른 순간의 글 칸 → 새 1안(예전 글은 [이전 글로 되돌리기]). 기다리는 사이 직접 고친 글만 덮지 않는다.
   */
  const runAi = async (pick?: { goal: ThreadGoal | ''; template: ThreadTemplateKey | ''; tag: string }, auto = false) => {
    if (ai.busy || fix.busy) return
    const atClick = bodyNow.current
    setAi({ busy: true, error: '', drafts: [] })
    setLive([])
    const use = pick ?? { goal: draft.goal, template: draft.template, tag: draft.tag }
    try {
      const context = writeContext(use)
      const run = await callAssist({ requestId: newRequestId(), assistId: 'threads.write', page: 'threads', choice: readChoice(), context, onItems: setLive, ...(draft.clientId ? { tagClient: draft.clientId } : {}) })
      const { drafts: raw, tag } = parseThreadDrafts(run.structured, myTags)
      if (!raw.length) throw new AssistError('provider_error', 'AI 답에서 글을 찾지 못했어요 — 다시 눌러 주세요.')
      // D-561 한 번 누르면 90점까지 — 점수 높은 안이 1안(글 칸에 들어갈 안)
      const tagNow = use.tag || tag || draft.tag
      const scoreOf = (d: ThreadDraft) => scoreThreadDraft(d, use.template, tagNow)
      const drafts = bestFirst(raw, (d) => scoreOf(d)?.score ?? 0)
      setAi({ busy: false, error: '', drafts })
      if (tag) setDraft((d) => (d.tag ? d : { ...d, tag }))
      if (auto) {
        // 기다리는 사이 글 칸을 직접 고쳤으면 덮지 않는다(누른 순간의 글과 지금 글이 다르면)
        const first = drafts[0]
        const fill = bodyNow.current === atClick
        if (fill) {
          set({ body: first.body, source: 'ai', selfComment: ownReply(first.selfComment, ending, postId()), checks: first.checks, ...(first.template ? { template: first.template, goal: goalFor(first.template, use.goal) } : {}) })
          setEditing(true)
          const had = atClick.trim() && atClick.trim() !== first.body.trim()
          const sc = scoreOf(first)
          const polishNow = needsPolish(sc) && aiOk
          setFix(had ? { busy: false, error: '', before: atClick, fixed: first.body, why: 'new' } : { busy: false, error: '', before: '', fixed: '' })
          showToast(
            polishNow && sc
              ? `AI가 쓴 안 가운데 가장 높은 안(${sc.score}점)을 넣었어요 — 90점이 안 돼 AI가 고칠 곳만 한 번 더 다듬는 중이에요.`
              : `${had ? '새 글(1안)로 바꿨어요 — 예전 글은 [이전 글로 되돌리기] 로 돌릴 수 있어요.' : '완성 글(1안)을 글 칸에 넣었어요.'}${drafts.length > 1 ? ' 다른 안은 글 칸 바로 위 단추로 바꿔 봐요.' : ''}`,
          )
          // D-560 대표 "생기면 아래에 딱 떠야 눈에 바로 띈다" — 글 칸으로 내려가 잠깐 빛나게
          scrollAndFlash('thr-editor')
          // D-561 90점이 안 되면 자동으로 한 번 더(점수가 내려가면 AI가 처음 쓴 글 그대로)
          if (polishNow && sc) {
            const tplNow = (first.template || use.template) as ThreadTemplateKey | ''
            await polish(first.body, sc, { goal: use.goal, template: tplNow, tag: tagNow }, had ? { to: atClick, why: 'new' } : { to: first.body, why: 'fix' }, true)
          }
        } else showToast('기다리는 사이 고치신 글은 그대로 두었어요 — AI 글은 위 "AI로 완성 글 쓰기" 아래에서 골라 넣어요.')
      }
    } catch (e) {
      setAi({ busy: false, error: e instanceof Error && e.message ? e.message : '다시 눌러 주세요.', drafts: [] })
    }
  }
  const runQuick = () => {
    if (!draft.topic.trim()) return
    // 형식을 아직 안 정했으면 추천대로 정해 두고 쓴다 — '형식 직접 고르기' 에도 그대로 보인다
    const pick = draft.template ? { goal: eff.goal, template: draft.template, tag: draft.tag || rec.tag } : { goal: rec.goal, template: rec.template, tag: draft.tag || rec.tag }
    if (!draft.template || !draft.tag) set({ goal: pick.goal, template: pick.template, tag: pick.tag, ...(draft.template ? {} : { formatBy: 'rec' as const }) })
    return runAi(pick, true)
  }
  /**
   * D-546 첫마디 10개 → [이걸로 쓰기] — 글이 비어 있으면 첫마디 + 추천 틀의 나머지 뼈대로 시작,
   * 쓰던 글이 있으면 첫 줄만 바꾼다(한 번 묻고).
   */
  const applyFirstLine = (line: string) => {
    const cur = draft.body
    if (!cur.trim()) {
      const t = templateOf(eff.template)
      const rest = t ? skeletonDraft(t, '').split('\n\n').slice(1).join('\n\n') : ''
      if (!draft.template) set({ goal: eff.goal, template: eff.template, tag: draft.tag || rec.tag, formatBy: 'rec' })
      startBody(rest ? `${line}\n\n${rest}` : line, 'hand')
      showToast('첫마디로 글을 시작했어요 — 아래 [ ] 칸을 채워 주세요.')
      return
    }
    const rows = cur.split('\n')
    const i = rows.findIndex((r) => r.trim())
    if (rows[i]?.trim() === line.trim()) return
    if (!window.confirm('지금 글의 첫 줄을 이 첫마디로 바꿀까요? (나머지는 그대로예요)')) return
    rows[i] = line
    set({ body: rows.join('\n') })
    setEditing(true)
    showToast('첫 줄을 바꿨어요.')
    document.getElementById('thr-editor')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  /** 글 하나의 올리기 전 점수(규칙) — 다른 안 · 자동 다듬기 비교에 */
  const scoreThreadDraft = (d: Pick<ThreadDraft, 'body' | 'template' | 'selfComment'>, tpl: ThreadTemplateKey | '', tag: string): PostScore | null =>
    scorePost({ kind: 'thread', text: d.body, lines: lintThreadPost({ body: d.body, template: d.template || tpl, tag, selfComment: d.selfComment, recent: store.posts, id: draft.id, today, facts: factsText }).lines })
  /**
   * D-559 고칠 곳만 AI 로 — before 글을 점수에서 뺀 곳과 함께 보내 고친 글을 받아 글 칸에.
   * D-561 auto = [완성 글 쓰기] 뒤 90점이 안 돼 자동으로 한 번 — 점수가 내려가면 처음 글 그대로 · 다른 안(2안 · 3안)은 남긴다.
   * undo = 되돌리기 단추가 돌아갈 글(그 전에 쓰던 글이 있으면 그 글 · 없으면 고치기 전 글).
   */
  const polish = async (before: string, sc: PostScore, use: { goal: ThreadGoal | ''; template: ThreadTemplateKey | ''; tag: string }, undo: { to: string; why: 'fix' | 'new' }, auto: boolean) => {
    const idle = { busy: false, error: '', before: '', fixed: '' }
    const keepUndo = undo.to.trim() && undo.to !== before ? { busy: false, error: '', before: undo.to, fixed: before, why: undo.why } : idle
    setFix({ ...idle, busy: true, auto })
    try {
      const run = await callAssist({ requestId: newRequestId(), assistId: 'threads.write', page: 'threads', choice: readChoice(), context: writeContext(use, { body: before, fixes: fixLines(sc) }), ...(draft.clientId ? { tagClient: draft.clientId } : {}) })
      const { drafts } = parseThreadDrafts(run.structured, myTags)
      const first = drafts[0]
      if (!first?.body.trim()) throw new AssistError('provider_error', 'AI 답에서 고친 글을 찾지 못했어요 — 다시 눌러 주세요.')
      // 기다리는 사이 글 칸을 고쳤으면 덮지 않는다
      if (bodyNow.current !== before) {
        if (!auto) setAi({ busy: false, error: '', drafts })
        setFix(idle)
        showToast(auto ? '기다리는 사이 글을 고치셔서 그대로 두었어요.' : '기다리는 사이 글을 고치셔서 그대로 두었어요 — AI가 고친 글은 "AI로 완성 글 쓰기" 아래 1안에 있어요.')
        return
      }
      const after = scoreThreadDraft(first, use.template, use.tag)
      if (auto && !polishedWins(sc.score, after?.score)) {
        setFix(keepUndo)
        showToast(`한 번 더 다듬어 봤지만 점수가 오르지 않아 AI가 처음 쓴 글(${sc.score}점)을 그대로 두었어요 — 빨간 · 노란 줄만 직접 고쳐 주세요.`)
        return
      }
      // 직접 누른 고치기는 고친 답 전체를 '다른 안' 으로 · 자동 다듬기는 1안만 바꾸고 2안 · 3안은 남긴다
      if (auto) setAi((a) => ({ ...a, drafts: a.drafts.map((d, k) => (k === 0 ? { ...d, body: first.body, checks: first.checks, selfComment: first.selfComment || d.selfComment } : d)) }))
      else setAi({ busy: false, error: '', drafts })
      set({ body: first.body, source: 'ai', checks: first.checks, ...(first.selfComment ? { selfComment: first.selfComment } : {}) })
      setFix({ busy: false, error: '', before: undo.to, fixed: first.body, why: undo.why })
      showToast(auto ? `한 번 더 다듬었어요 — ${sc.score}점 → ${after?.score ?? sc.score}점` : `고쳐 썼어요 — ${sc.score}점 → ${after?.score ?? sc.score}점`)
    } catch (e) {
      const msg = e instanceof Error && e.message ? e.message : '다시 눌러 주세요.'
      setFix(auto ? { ...keepUndo, error: `한 번 더 다듬기는 못 했어요(${msg}) — 글은 AI가 처음 쓴 그대로예요.` } : { ...idle, error: msg })
    }
  }
  const runFix = async () => {
    if (fix.busy || ai.busy || !score || score.pass) return
    await polish(draft.body, score, { goal: draft.goal, template: draft.template, tag: draft.tag }, { to: draft.body, why: 'fix' }, false)
  }
  const undoFix = () => {
    if (!fix.before) return
    set({ body: fix.before })
    setFix({ busy: false, error: '', before: '', fixed: '' })
    showToast(fix.why === 'new' ? '이전 글로 돌렸어요.' : '고치기 전 글로 돌렸어요.')
  }

  /** D-560 글 칸 위 '다른 안' — 바로 바꾸고 예전 글은 [이전 글로 되돌리기] */
  const swapDraft = (d: ThreadDraft) => {
    const prev = draft.body
    if (prev.trim() === d.body.trim()) return
    set({ body: d.body, source: 'ai', selfComment: ownReply(d.selfComment, ending, postId()), checks: d.checks, ...(d.template ? { template: d.template, goal: goalFor(d.template, draft.goal) } : {}) })
    setEditing(true)
    setFix(prev.trim() ? { busy: false, error: '', before: prev, fixed: d.body, why: 'new' } : { busy: false, error: '', before: '', fixed: '' })
  }
  const takeDraft = (d: ThreadDraft) => {
    if (!startBody(d.body, 'ai')) return
    set({ selfComment: ownReply(d.selfComment, ending, postId()), checks: d.checks, ...(d.template ? { template: d.template, goal: goalFor(d.template, draft.goal) } : {}) })
  }

  const save = async (posted: boolean) => {
    if (!draft.body.trim()) return showToast('글이 비어 있어요.')
    if (readOnly) return showToast('팀장 화면을 보는 중에는 저장하지 않습니다.')
    if (saving) return
    setSaving(true)
    try {
      const opened = draft.id ? store.posts.find((p) => p.id === draft.id) : undefined
      // D-1047 저장해 둔 글을 연 채로 통째로 새로 썼으면 새 글로(예전 글 · 숫자를 덮지 않는다)
      const fresh = savesAsNew(opened && { status: opened.status, topic: opened.topic, text: opened.body }, { topic: draft.topic, text: draft.body })
      const prev = fresh ? undefined : opened
      const saved = await store.save({
        id: fresh ? undefined : draft.id,
        template: draft.template,
        goal: draft.goal,
        topic: draft.topic,
        tag: draft.tag,
        body: draft.body.trim(),
        selfComment: draft.selfComment.trim(),
        checks: draft.checks,
        status: posted ? 'posted' : (prev?.status ?? 'draft'),
        // 밤새 열어 둔 화면에서 눌러도 누른 그날로(예전에는 화면을 그린 날)
        postedOn: posted ? (prev?.postedOn || todayLocalDate()) : (prev?.postedOn ?? ''),
        stats: prev?.stats ?? EMPTY_STATS,
        source: draft.source,
        ...(draft.clientId ? { clientId: draft.clientId } : {}),
      })
      if (posted) {
        setDraft(() => ({ ...EMPTY_DRAFT }))
        setAi({ busy: false, error: '', drafts: [] })
        setEditing(false)
        showToast(`${fresh ? '새 글로 기록표에 올렸어요(열어 둔 예전 글은 그대로예요)' : '기록표에 올렸어요'} — 하루 이틀 뒤 숫자를 적어 주세요.`)
        onRecords()
      } else {
        set({ id: saved.id })
        showToast(fresh ? '새 글로 저장했어요 — 열어 둔 예전 글은 그대로예요.' : saved.status === 'posted' ? '고친 글을 저장했어요 — 기록표의 "올린 글" 에 있어요.' : '저장했어요 — 기록표의 "쓰다 둔 글" 에 있어요.')
      }
    } catch (e) {
      showToast(e instanceof Error && e.message ? `저장하지 못했어요 — ${e.message} (적은 글은 이 화면에 그대로 있어요)` : '저장하지 못했어요 — 적은 글은 이 화면에 그대로 있어요.')
    } finally {
      setSaving(false)
    }
  }

  // D-507 계속 쓰기 — 글 칸이 비어 있고 쓰다 둔 글이 있으면 맨 위 한 줄 [이어서 쓰기](가장 최근에 저장한 것)
  const lastDraft = !draft.body.trim() && !draft.id ? [...store.posts].filter((p) => p.status === 'draft' && p.body.trim()).sort((a, b) => b.savedAt.localeCompare(a.savedAt))[0] : undefined
  // D-630 쓰던 글이 이 기기에 남아 있으면(저장 전 글 · 다른 기기에서 이어 온 글) — 글 칸을 펼치는 대신 맨 위 한 줄 [이어서 쓰기]
  const pending = !editorOpen && draft.body.trim() ? draft.body.trim().split('\n')[0].slice(0, 20) : ''
  return (
    <div className="flex flex-col gap-4" data-testid="thr-write">
      {cases.sheet}
      {pending && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-(--radius-control) border border-slate-200 bg-white px-3 py-2.5" data-testid="thr-resume" data-kind="local">
          <span className="min-w-0 flex-1 basis-48">
            <span className="t-meta block font-semibold text-slate-600">쓰던 글</span>
            <span className="t-sub block font-semibold break-keep text-slate-900 [overflow-wrap:anywhere]" data-testid="thr-resume-line">
              {pending}
            </span>
          </span>
          <button type="button" onClick={openEditor} className="tap t-sub inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-(--radius-control) bg-brand-600 px-4 font-bold text-white hover:bg-brand-700" data-testid="thr-resume-go">
            이어서 쓰기
          </button>
        </div>
      )}
      {!pending && lastDraft && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-(--radius-control) border border-slate-200 bg-white px-3 py-2.5" data-testid="thr-resume" data-kind="saved">
          <span className="min-w-0 flex-1 basis-48">
            <span className="t-meta block font-semibold text-slate-600">쓰다 둔 글</span>
            <span className="t-sub block font-semibold break-keep text-slate-900 [overflow-wrap:anywhere]" data-testid="thr-resume-line">
              {lastDraft.body.trim().split('\n')[0].slice(0, 20)}
            </span>
          </span>
          <button
            type="button"
            onClick={() => {
              setDraft(() => ({ ...EMPTY_DRAFT, id: lastDraft.id, goal: lastDraft.goal, template: lastDraft.template, topic: lastDraft.topic, tag: lastDraft.tag, body: lastDraft.body, selfComment: lastDraft.selfComment, checks: lastDraft.checks, source: lastDraft.source }))
              openEditor()
            }}
            className="tap t-sub inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-(--radius-control) bg-brand-600 px-4 font-bold text-white hover:bg-brand-700"
            data-testid="thr-resume-go"
          >
            이어서 쓰기
          </button>
        </div>
      )}
      {/* MUX-2 주제 하나 → 바로 쓰기 — 형식은 오늘 계획 · 이번 주 잘 된 틀로 추천(규칙). 직접 고르기는 아래에 접어 둠(지운 것 없음) */}
      <QuickStart
        testPrefix="thr"
        topic={draft.topic}
        onTopic={(t) => set({ topic: t })}
        onPick={pickTopic}
        chips={mine.chips}
        waiting={!mine.ready}
        topicNote={mine.line(aiOk)}
        recLabel={`${GOALS.find((g) => g.key === eff.goal)?.label ?? ''} · ${eff.template} ${templateOf(eff.template)?.name ?? ''}`}
        recWhy={rec.why}
        recTip={templateOf(eff.template) ? templateTip(templateOf(eff.template) as ThreadTemplate) : undefined}
        picked={!!draft.template && draft.formatBy !== 'rec'}
        onChangeFormat={openFormats}
        facts={
          <>
            <FactsBox value={draft.facts} onChange={(v) => set({ facts: v })} testPrefix="thr" what="글" onCase={cases.open} />
            {draft.clientId && <CaseClientTag name={cases.nameOf(draft.clientId)} onRemove={() => set({ clientId: undefined })} testPrefix="thr" />}
          </>
        }
        ai={{ ok: aiOk, busy: ai.busy, error: ai.error, label: 'AI로 완성 글 쓰기', onRun: () => void runQuick(), live }}
        fallback={{ label: aiOk ? '뼈대만 받기' : '뼈대로 시작', onClick: startSkeleton }}
        // D-630 [직접 쓰기] — 예전 2단계 한 줄에 있던 단추(같은 시험 이름) · 글 칸이 열려 있으면 숨김
        onHand={editorOpen ? undefined : openEditor}
        more={
          <>
            {/* D-298 대표 "[형식 바꾸기] 누르면 아래에 쭉 뜨는 건 좋은데 막상 내려 보면 눈에 안 들어온다 · 색이 없다" —
                보라 테두리 칸 · 펼치며 잠깐 빛남 · 안은 색 구역 넷(① 반응 하늘 · ② 틀 보라 · ③ 태그 초록 · ④ 남의 글 회색) */}
            <Fold
              id="thr.formats"
              title="내 맞춤 — 형식 직접 고르기"
              hint="자세히 하고 싶을 때만 여세요. 추천 형식 대신 글 모양(틀)을 직접 고르고, 원하는 반응 · 내 주제 태그를 정해요. 고른 틀에서 [이 틀로 완성 글 쓰기] 를 누르면 그 틀로 바로 써요. 안에: 원하는 반응 · 틀 23가지 · 내 주제 태그 · 이번 주 잘 된 형식"
              icon={<SlidersHorizontal aria-hidden="true" className="size-5 text-violet-600" />}
              summary={draft.tag ? `#${draft.tag}` : undefined}
              className="scroll-mt-24 data-[open=1]:pb-2"
              keepClosed
              testId="thr-choose"
            >
              {/* D-558 '내 맞춤' 안으로 옮김 — D-275 이번 주 잘 터진 형식 — 참고만(기본은 우리 공식) · 없으면 월요일에 적으라고 한 줄. MUX-2 주제 고르기 아래로(첫 행동이 먼저 보이게) */}
              <div className="flex flex-wrap items-center gap-2 pt-1" data-testid="thr-week-hint">
                <p className="t-sub min-w-[12rem] flex-1 break-keep text-slate-700 max-sm:basis-full">
                  {hotKeys.size ? (
                    <>
                      <b className="text-slate-900">이번 주 반응 좋았던 형식(참고)</b> · <TplNames keys={[...hotKeys]} /> — 기본은 우리 공식, AI 는 글 하나에만 참고해요
                    </>
                  ) : (
                    '이번 주 반응이 좋았던 글의 형식을 아직 안 적었어요 — 월요일에 한 번, 인기 글 3~5개의 모양만 적으면 돼요(매일 모을 필요 없어요)'
                  )}
                </p>
                <Button size="sm" variant="ghost" onClick={onRoutine} data-testid="thr-week-go">
                  {hotKeys.size ? '고치기' : '적으러 가기'}
                </Button>
              </div>
              {plan && (
                <div className="flex flex-wrap items-center gap-2" data-testid="thr-plan">
                  <p className="t-sub min-w-[12rem] flex-1 break-keep leading-relaxed text-slate-700">
                    <CalendarCheck aria-hidden="true" className="mr-1 inline size-4 align-[-0.15em] text-amber-600" />
                    <b className="text-slate-900">오늘({plan.day}) 계획 — {plan.label}</b> · <TplNames keys={plan.picks} />
                  </p>
                  <Button size="sm" variant="secondary" onClick={() => set({ goal: plan.goal, template: plan.picks[0], formatBy: 'hand' })} data-testid="thr-plan-use">
                    이 계획으로
                  </Button>
                </div>
              )}
              <ToneSection n="1" tone="sky" title="원하는 반응" help="이 글을 읽은 사람이 무엇을 해 주면 좋겠는지 골라요. 고르면 그 반응에 잘 맞는 틀만 남아요." testId="thr-sec-goal">
                <BigChoices items={GOAL_CHOICES} value={draft.goal} onPick={pickGoal} label="원하는 반응" testPrefix="thr-goal" />
              </ToneSection>
              <ToneSection n="2" tone="violet" title="틀 고르기" help="틀 = 글을 쓰는 순서예요. 잘 된 글 수백 개를 보고 모양이 같은 것끼리 묶었어요. 틀 이름에 마우스를 올리면 뜻 · 예시가 나와요." testId="thr-sec-tpl">
                {/* D-299 대표 "틀 3개가 고정이라 별로 — 먼저 추천해 주고, 23개가 조그맣게라도 다 나열돼서 마우스를 올리면 정의 · 예시" —
                    ① 추천 틀(반응 · 오늘 계획) 큰 단추 ② 그 아래 틀 전부 작은 색 단추(반응 색 · ★ 추천 · 이번 주 잘 됨) — 어느 것이든 바로 고른다 */}
                <div className="flex flex-wrap items-center gap-2">
                  <p className="t-sub min-w-[12rem] flex-1 break-keep text-slate-700" data-testid="thr-picks-why">
                    <b className="text-brand-700">★ 추천</b> ·{' '}
                    {goal ? `'${goal.label}' 에 잘 된 틀 — 앞쪽일수록 실제 숫자가 좋았어요.` : plan ? `오늘(${plan.day}) 계획 '${plan.label}' 에 맞는 틀이에요.` : '자주 쓰는 틀이에요.'} 작은 이름표는 그 틀로 잘 받는 반응이에요. 아래에서 다른 틀도 바로 골라요.
                  </p>
                  <Button size="sm" variant="ghost" onClick={onLibrary} data-testid="thr-all-templates">
                    <BookOpen aria-hidden="true" className="size-4" /> 틀 설명서
                  </Button>
                </div>
                <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3" data-testid="thr-picks">
                  {picks.map((t) => (
                    <li key={t.key} className="min-w-0">
                      <TemplateButton t={t} on={draft.template === t.key} hot={hotKeys.has(t.key)} ctx={draft.goal || plan?.goal || ''} onClick={() => set({ template: t.key, goal: draft.goal || t.goals[0], formatBy: 'hand' })} />
                    </li>
                  ))}
                </ul>
                <div className="flex flex-col gap-2 pt-1" data-testid="thr-all-tpls">
                  <p className="t-sub flex flex-wrap items-center gap-x-3 gap-y-1 break-keep text-slate-700">
                    <b className="text-slate-900">틀 전부 — 눌러서 바로 골라요</b>
                    <span className="text-slate-500">마우스를 올리면 뜻 · 예시{' · '}휴대폰은 누르면 아래 상자에</span>
                  </p>
                  {/* D-299 색 읽는 법 — 색 = 그 틀이 잘 되는 반응 · 점 두 개 = 두 반응에 다 좋음 · 고른 반응에 맞는 틀은 진하게 */}
                  <p className="t-sub flex flex-wrap items-center gap-x-3 gap-y-1 break-keep text-slate-600" data-testid="thr-color-legend">
                    <span>
                      <b className="text-slate-800">색 = 잘 되는 반응</b> · 점이 두 개면 두 반응에 다 좋아요
                      {goal ? (
                        <>
                          {' · '}
                          <b className={TONES[GOAL_TONE[goal.key]].ink}>'{goal.label}'</b> 에 맞는 틀은 진하게
                        </>
                      ) : null}
                    </span>
                    <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1" aria-label="색 뜻">
                      {GOAL_CHOICES.map((g) => (
                        <span key={g.key} className="t-meta inline-flex items-center gap-1 text-slate-600">
                          <span aria-hidden="true" className={`inline-block size-2.5 rounded-full ${TONES[g.tone].bar}`} />
                          {g.label}
                        </span>
                      ))}
                    </span>
                  </p>
                  {/* 휴대폰도 두 줄(8.5rem) — 큰 글자면 저절로 한 줄 */}
                  <ul className="grid gap-1.5" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 8.5rem), 1fr))' }}>
                    {THREAD_TEMPLATES.map((t) => (
                      <li key={t.key} className="min-w-0">
                        <MiniTemplate t={t} on={draft.template === t.key} rec={picks.some((x) => x.key === t.key)} hot={hotKeys.has(t.key)} ctx={draft.goal} onClick={() => set({ template: t.key, goal: goalFor(t.key, draft.goal), formatBy: 'hand' })} />
                      </li>
                    ))}
                  </ul>
                </div>
                {tpl && (
                  <div className="flex flex-col gap-2 rounded-(--radius-control) border border-slate-200 bg-white px-3 py-3" data-testid="thr-tpl-detail">
                    <p className="t-body font-bold break-keep text-slate-900">
                      {tpl.key} {tpl.name} <span className="t-meta font-normal text-slate-600">· {tpl.reaction}</span>
                    </p>
                    {/* D-298 쉽게 말하면 · 예시 — 휴대폰(마우스 없음)도 고르면 여기서 본다 */}
                    <p className="t-sub flex items-start gap-1.5 break-keep text-slate-800" data-testid="thr-tpl-plain">
                      <Lightbulb aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-slate-500" />
                      <span className="min-w-0">
                        <b>쉽게 말하면</b> {TEMPLATE_EASY[tpl.key].plain}
                      </span>
                    </p>
                    <p className="t-sub rounded-(--radius-control) border border-slate-200 bg-white px-3 py-2 break-keep whitespace-pre-line text-slate-800" data-testid="thr-tpl-sample">
                      <b className="text-slate-900">예시</b>
                      {'\n'}
                      {TEMPLATE_EASY[tpl.key].sample}
                    </p>
                    <ol className="t-sub flex flex-wrap items-center gap-x-1.5 gap-y-1 break-keep text-slate-700" aria-label="뼈대">
                      {tpl.skeleton.map((s, i) => (
                        <li key={s} className="inline-flex items-center gap-1.5">
                          {i > 0 && <span aria-hidden="true" className="text-slate-400">→</span>}
                          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-slate-900">{s}</span>
                        </li>
                      ))}
                    </ol>
                    <p className="t-sub break-keep text-slate-700">
                      <b>왜 되나</b> {tpl.why}
                    </p>
                    {!isMarketingCustomer() && (
                      <p className="t-sub break-keep text-slate-700">
                        <b>우리가 쓰면</b> {tpl.ours}
                      </p>
                    )}
                    {tpl.caution && (
                      <p className="t-sub flex items-start gap-1.5 break-keep text-warning-800">
                        <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" /> {tpl.caution}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {tpl.example && !isMarketingCustomer() && (
                        <Button size="sm" variant="secondary" onClick={() => startBody(tpl.example ?? '', 'example', tpl.exampleTag)} data-testid="thr-use-example">
                          <FilePlus2 aria-hidden="true" className="size-4" /> 예시 글로 시작
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" onClick={() => startBody(skeletonDraft(tpl, draft.topic), 'hand')} data-testid="thr-use-skeleton">
                        빈 틀로 시작
                      </Button>
                    </div>
                    {/* D-558 대표 "형식 · 예시를 보고 고른 다음 요청 한 줄 달고 한 번 누르면 완성 글" — 이 틀로 AI 한 번(위 '더 바라는 점' 도 같이) */}
                    {aiOk && (
                      <div className="flex flex-col gap-1.5 border-t border-slate-100 pt-2.5" data-testid="thr-tpl-ai-box">
                        <input value={request} onChange={(e) => setRequest(e.target.value)} maxLength={200} placeholder="더 바라는 점(선택) — 예: 50대 사장님께 말하듯" aria-label="이 틀로 쓸 때 더 바라는 점" className="t-sub min-h-11 w-full min-w-0 rounded-(--radius-control) border border-slate-300 bg-white px-3" data-testid="thr-tpl-request" />
                        <div className="flex flex-wrap items-center gap-2">
                          <AiConfirm>
                            <Button size="sm" variant="primary" className="bg-violet-600 hover:bg-violet-700" onClick={() => void runAi({ goal: goalFor(tpl.key, draft.goal), template: tpl.key, tag: draft.tag || rec.tag }, true)} disabled={ai.busy || !draft.topic.trim()} data-testid="thr-tpl-ai">
                              {ai.busy ? 'AI가 쓰는 중…' : `${tpl.key} 틀로 완성 글 쓰기`}
                            </Button>
                          </AiConfirm>
                          {!draft.topic.trim() && <span className="t-meta text-slate-600">위 1번에서 주제를 먼저 고르세요.</span>}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </ToneSection>
              <ToneSection n="3" tone="emerald" title="내 주제 태그 1개" help="스레드에서 글 주제를 묶어 주는 낱말이에요. 계정마다 달라요 — 내가 쓴 글의 태그 · 내 채널 설계 기준의 본업에서 골라 두었고, 없으면 직접 적어요." testId="thr-sec-tag">
                <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="주제 태그" data-testid="thr-tags">
                  {myTags.map((t) => (
                    <button key={t} type="button" role="radio" aria-checked={draft.tag === t} onClick={() => set({ tag: draft.tag === t ? '' : t })} className={toneChip('emerald', draft.tag === t)} data-testid={`thr-tag-${t}`} data-tag={t}>
                      #{t}
                    </button>
                  ))}
                </div>
                <form
                  className="flex flex-wrap items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    const t = cleanTag(tagInput)
                    if (!t) return
                    set({ tag: t })
                    setTagInput('')
                  }}
                >
                  <input value={tagInput} onChange={(e) => setTagInput(e.target.value)} maxLength={20} placeholder="태그 직접 적기 — 예: 세무사무소" aria-label="주제 태그 직접 적기" className="t-sub min-h-11 w-56 max-w-full min-w-0 rounded-(--radius-control) border border-slate-300 bg-white px-3" data-testid="thr-tag-input" />
                  <Button size="sm" variant="secondary" type="submit" disabled={!cleanTag(tagInput)} data-testid="thr-tag-add">
                    이 태그로
                  </Button>
                </form>
              </ToneSection>
            </Fold>
          </>
        }
        hooks={<FirstLineMaker testPrefix="thr" channel="threads" topic={draft.topic} facts={draft.facts} aiOk={aiOk} onUse={applyFirstLine} />}
        request={aiOk ? { value: request, onChange: setRequest, placeholder: '예: 50대 사장님께 말하듯 · 사례 하나 넣어서 · 댓글 받는 질문으로 끝내기' } : undefined}
        reference={
          <details className="py-0.5" data-testid="thr-ref-box">
            <summary className="sum-chev tap t-sub min-h-9 cursor-pointer font-semibold text-slate-800">
              {/* D-602 꺾쇠(flex) 옆에 글 한 덩어리 — 휴대폰에서 글이 칸처럼 쪼개지지 않게 */}
              <span className="min-w-0 break-keep">
                <FilePlus2 aria-hidden="true" className="mr-1 inline size-4 align-[-0.15em] text-slate-500" />
                잘된 글 붙여넣기 <span className="font-normal text-slate-600">— 그 모양대로 써요 · 저장 안 함</span>
              </span>
            </summary>
            <textarea value={draft.reference} onChange={(e) => set({ reference: e.target.value })} rows={4} className="t-body mt-2 w-full min-w-0 rounded-(--radius-control) border border-slate-300 bg-white px-3 py-2" placeholder="반응 좋았던 남의 스레드 글을 붙여 넣으세요 — 첫 줄 기법 · 줄 수 · 끝 방식만 빌리고 문장은 새로 씁니다" data-testid="thr-ref" />
          </details>
        }
      >
        {/* D-680 주제 · 사실에 내 고객 이름이 있으면 AI 로 쓰기 전에 짚는다(글 칸이 열려 있으면 그 옆 규칙 검사 위에) */}
        {!editorOpen && cases.guard('start')}
        {ai.drafts.length > 0 && (
          <ul className="grid grid-cols-1 gap-2 lg:grid-cols-3" data-testid="thr-ai-drafts">
            {ai.drafts.map((d, i) => (
              <AiDraftCard key={i} n={i + 1} d={d} tag={draft.tag} recent={store.posts} facts={factsText} onUse={() => takeDraft(d)} />
            ))}
          </ul>
        )}
      </QuickStart>


      {/* D-630 2단계는 글을 열기 전에는 그리지 않는다(예전: 한 줄 + [직접 쓰기] — 그 단추는 1단계 큰 단추 옆으로) */}
      {!editorOpen ? null : (
      <Surface className="flex flex-col gap-3">
        <div id="thr-editor" className="scroll-mt-24">
          <StepTitle n="2">고치기 · 규칙 검사</StepTitle>
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]" data-testid="thr-editor">
          <div className="flex min-w-0 flex-col gap-2">
            {ai.drafts.length > 1 && <AltDrafts drafts={ai.drafts} current={draft.body} tag={draft.tag} recent={store.posts} facts={factsText} onPick={swapDraft} />}
            <label className="flex flex-col gap-1">
              <span className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="t-sub font-semibold text-slate-700">
                  글{tpl && ' — '}
                  {tpl && <TplName k={tpl.key} />}
                </span>
                <span className={`t-sub font-bold tabular-nums ${lint.chars > THREAD_MAX ? 'text-danger-700' : 'text-slate-600'}`} data-testid="thr-count">
                  {lint.chars} / {THREAD_MAX}자
                </span>
              </span>
              <textarea value={draft.body} onChange={(e) => typeBody(e.target.value)} rows={13} placeholder={'첫 줄 15~25자\n둘째 줄 = 왜 너 얘기인지\n\n한 줄에 한 생각\n\n끝 = 대답하기 쉬운 것 하나'} className="t-body w-full min-w-0 rounded-(--radius-control) border border-slate-300 bg-white px-3 py-2 leading-relaxed" data-testid="thr-body" />
            </label>
            <div className="flex flex-col gap-1">
            <label className="flex flex-col gap-1">
              {/* D-650 칸 이름은 짧게 — 언제 · 무엇을 적는지는 ⓘ(조회 1,000 넘으면 · 진단 · 자료 안내는 여기만) */}
              <HintTip tip="내 글에 내가 다는 첫 댓글이에요. 본문에서는 팔지 않고, 진단 · 자료 · 링크 안내는 여기에만 적어요. 조회가 1,000을 넘으면 달아요." label="본인 댓글" tight>
                <span className="t-sub font-semibold text-slate-700">본인 댓글</span>
              </HintTip>
              <input value={draft.selfComment} onChange={(e) => set({ selfComment: e.target.value })} placeholder={isMarketingCustomer() ? '예: 자세한 정리는 프로필 링크에서' : '예: 3분 진단은 프로필 링크에서'} className="t-body min-h-11 w-full min-w-0 rounded-(--radius-control) border border-slate-300 bg-white px-3" data-testid="thr-comment" />
            </label>
            {/* D-1041 본문과 따로 붙이는 글이라 복사도 따로 · 연락 받는 길을 적어 뒀는데 안 들어 있으면 한 번에 */}
            {(draft.selfComment.trim() || !replyHasRoute(draft.selfComment, ending)) && (
              <div className="flex flex-wrap items-center gap-2">
                {draft.selfComment.trim() && (
                  <button type="button" onClick={() => void copyText(draft.selfComment.trim()).then((ok) => showToast(ok ? '본인 댓글을 복사했어요 — 올린 글 아래 댓글에 붙여 넣으세요.' : '복사하지 못했어요 — 글을 길게 눌러 복사해 주세요.'))} className="tap t-body inline-flex min-h-11 items-center gap-1.5 rounded-(--radius-control) border border-slate-300 bg-white px-3 font-semibold text-slate-800 hover:bg-slate-50" data-testid="thr-comment-copy">
                    <ClipboardCopy aria-hidden="true" className="size-4" /> 댓글 복사
                  </button>
                )}
                {!replyHasRoute(draft.selfComment, ending) && (
                  <button type="button" onClick={() => set({ selfComment: addRoute(draft.selfComment, ending, postId()) })} className="tap t-body inline-flex min-h-11 items-center rounded-(--radius-control) border border-slate-300 bg-white px-3 font-semibold text-slate-800 hover:bg-slate-50" data-testid="thr-comment-route">
                    연락 받는 길 넣기
                  </button>
                )}
              </div>
            )}
            </div>
            {draft.checks.length > 0 && (
              <div className="rounded-(--radius-control) border border-slate-200 bg-white px-3 py-2" data-testid="thr-checks">
                <p className="t-sub font-semibold text-warning-900">올리기 전 확인할 것(AI 가 적음)</p>
                <ul className="t-sub list-disc pl-5 break-keep text-warning-900">
                  {draft.checks.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => void copyText(draft.body.trim()).then((ok) => showToast(ok ? '글을 복사했어요 — 스레드에 붙여 넣으세요.' : '복사하지 못했어요 — 글을 길게 눌러 복사해 주세요.'))} disabled={!draft.body.trim()} data-testid="thr-copy">
                <ClipboardCopy aria-hidden="true" className="size-4" /> 복사
              </Button>
              {!readOnly && (
                <>
                  <Button variant="secondary" onClick={() => void save(false)} disabled={!draft.body.trim() || saving} data-testid="thr-save">
                    <Save aria-hidden="true" className="size-4" /> 저장
                  </Button>
                  <Button variant="primary" onClick={() => void save(true)} disabled={!draft.body.trim() || saving} data-testid="thr-posted" data-guide="fn-mk-posted">
                    <Send aria-hidden="true" className="size-4" /> 올렸어요 · 기록표로
                  </Button>
                </>
              )}
              <Button variant="ghost" onClick={() => (draft.body.trim() && !window.confirm('지금 글을 비우고 새로 쓸까요?') ? undefined : (setDraft(() => ({ ...EMPTY_DRAFT })), setAi({ busy: false, error: '', drafts: [] }), setEditing(false), window.scrollTo({ top: 0, behavior: 'smooth' })))} data-testid="thr-new">
                새 글
              </Button>
            </div>
            {/* D-583 올려 본 적이 없는 사람 — 접힌 한 줄(누르면 스레드에 올리는 다섯 걸음) */}
            <PostingHowTo channels={['threads']} testId="thr-howto" plain />
            {/* D-274 보충본 1-3 "한 주제를 여러 채널로" — 같은 소재 · 태그를 들고 릴스 · 틱톡으로 */}
            {draft.topic.trim() && (
              <Button variant="ghost" className="self-start" onClick={() => navigate(`/marketing/shorts?topic=${encodeURIComponent(draft.topic.trim())}`)} data-testid="thr-to-shorts">
                같은 소재로 릴스 · 틱톡 만들기 →
              </Button>
            )}
            {(draft.template === 'P' || lint.ending === 'material') && <ShareKit testId="thr-share" />}
          </div>
          <div className="flex min-w-0 flex-col gap-2">
            <PostScoreBar score={draft.body.trim() ? score : null} testPrefix="thr" aiOk={aiOk} busy={fix.busy} busyLabel={fix.auto ? 'AI가 90점까지 한 번 더 다듬는 중…' : undefined} error={fix.error} onFix={() => void runFix()} onUndo={fix.before && fix.fixed === draft.body ? undoFix : null} undoLabel={fix.why === 'new' ? '이전 글로 되돌리기' : '고치기 전으로'} />
            <div className="flex flex-wrap items-center gap-2">
              <HintTip tip="글이 규칙대로 잘 써졌는지 바로 확인해 줘요(규칙 계산). 빨강 = 꼭 고칠 것 · 노랑 = 한 번 볼 것 · 초록 = 괜찮아요." label="규칙 검사" tight>
                <span className="t-sub font-semibold text-slate-700">규칙 검사</span>
              </HintTip>
              {lint.bad > 0 ? <Badge tone="danger">고칠 것 {lint.bad}</Badge> : <Badge tone="success">고칠 것 0</Badge>}
              {lint.warn > 0 && <Badge tone="warning">볼 것 {lint.warn}</Badge>}
            </div>
            {cases.guard('edit')}
            <LintList lines={draft.body.trim() ? lintShown : []} testId="thr-lint" />
            {!draft.body.trim() && <p className="t-sub break-keep text-slate-500">글을 쓰면 여기서 바로 확인해요.</p>}
            <details className="border-t border-slate-100 pt-2">
              <summary className="sum-chev tap t-sub cursor-pointer font-semibold text-slate-700">올리기 전 사람이 볼 것 {BEFORE_POST.length}가지</summary>
              <ul className="t-sub mt-1 list-disc pl-5 break-keep text-slate-700">
                {BEFORE_POST.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            </details>
          </div>
        </div>
      </Surface>
      )}

      {/* D-602 AI 도우미 판은 맨 아래로 — 1단계(주제 → 완성 글) · 2단계(고치기) 사이를 끊지 않게 */}
      {/* D-299 대표 "마케팅 · 브랜딩 어디서든 LLM 모델을 골라 요청" — 이 화면에도 AI 도우미 판: 모델 고르기 · 직접 묻기(스레드 공식으로 답) ·
          [스레드 글 3개 쓰기] 를 고른 모델로 → 답의 [글 칸에 넣기]. 띠에는 단추를 늘어놓지 않는다(위 [AI로 바로 쓰기] 와 겹치지 않게) */}
      {aiOk && (
        <Suspense fallback={null}>
          <AiAssist
            page="threads"
            title="스레드"
            // D-628 이 화면의 대화창 — 오른쪽 판에(붙일 폭이 되면 저절로 · 오른쪽 끝 [대화])
            dock="auto"
            presets={['threads.write']}
            quick={0}
            build={() => ({ context: writeContext({ goal: draft.goal, template: draft.template, tag: draft.tag }), links: {} })}
            itemActions={(id) =>
              id === 'threads.write'
                ? [
                    {
                      id: 'thr-use',
                      label: '글 칸에 넣기',
                      primary: true,
                      run: (item) => {
                        const d = parseThreadDrafts({ headline: '', items: [item] } as AssistAnswer, myTags).drafts[0]
                        if (!d) return false
                        takeDraft(d)
                        return true
                      },
                    },
                  ]
                : null
            }
          />
        </Suspense>
      )}
    </div>
  )
}

function TemplateButton({ t, on, hot = false, ctx = '', onClick }: { t: ThreadTemplate; on: boolean; hot?: boolean; ctx?: ThreadGoal | ''; onClick: () => void }) {
  // D-298 번호 딱지는 그 틀의 반응 색 · 마우스를 올리면 쉽게 말하면 · 예시. D-299 추천 칸에서는 고른 반응 색으로 맞추고 잘 되는 반응 딱지를 붙인다
  const tone = TONES[toneOfTemplate(t, ctx)]
  return (
    <HoverTip block className="h-full" tip={<TipBody title={`${t.key} ${t.name}`} body={TEMPLATE_EASY[t.key].plain} example={TEMPLATE_EASY[t.key].sample} />} testId="thr-tpltip">
      <button type="button" aria-pressed={on} onClick={onClick} className={`tap flex h-full min-h-16 w-full min-w-0 flex-col items-start gap-1 rounded-(--radius-control) border px-3 py-2.5 text-left ${on ? 'border-brand-500 bg-white ring-2 ring-brand-200' : `${tone.line} bg-white ${tone.hover}`}`} data-testid={`thr-tpl-${t.key}`}>
        <span className="flex w-full min-w-0 flex-wrap items-center gap-1.5">
          <span className={`inline-flex size-7 shrink-0 items-center justify-center rounded-md border text-[0.875rem] font-bold ${tone.solid}`}>{t.key}</span>
          <span className="t-body min-w-0 flex-1 font-bold break-keep text-slate-900">{t.name}</span>
          {hot && (
            <Badge tone="warning" className="shrink-0">
              이번 주 잘 됨
            </Badge>
          )}
        </span>
        <span className="t-sub break-keep text-slate-600">{t.reaction}</span>
        <GoalTags t={t} />
      </button>
    </HoverTip>
  )
}

/** D-299 틀 전부 — 작은 색 단추(번호 딱지는 반응 색 · ★ 추천 · 🔥 이번 주 잘 됨) · 마우스를 올리면 쉽게 말하면 · 예시 */
function MiniTemplate({ t, on, rec, hot, ctx, onClick }: { t: ThreadTemplate; on: boolean; rec: boolean; hot: boolean; ctx: ThreadGoal | ''; onClick: () => void }) {
  const tone = TONES[toneOfTemplate(t, ctx)]
  // 고른 반응에 안 맞는 틀은 흐리게(그래도 누르면 고를 수 있다)
  const fits = !ctx || t.goals.includes(ctx)
  return (
    <HoverTip block className="h-full" tip={<TipBody title={`${t.key} ${t.name}`} body={TEMPLATE_EASY[t.key].plain} example={TEMPLATE_EASY[t.key].sample} />} testId="thr-tpltip">
      <button
        type="button"
        aria-pressed={on}
        onClick={onClick}
        className={`tap t-sub flex h-full min-h-11 w-full min-w-0 items-center gap-1.5 rounded-lg border px-2 py-1 text-left font-semibold break-keep ${on ? 'border-brand-500 bg-white text-brand-700 ring-2 ring-brand-200' : `${tone.line} bg-white text-slate-800 ${tone.hover}`} ${fits || on ? '' : 'opacity-50 hover:opacity-100'}`}
        data-testid={`thr-mini-${t.key}`}
        data-rec={rec ? '1' : '0'}
        data-fits={fits ? '1' : '0'}
      >
        <span aria-hidden="true" className={`inline-flex size-6 shrink-0 items-center justify-center rounded-md border text-[0.78rem] font-bold ${tone.solid}`}>
          {t.key}
        </span>
        {/* 반응 점은 이름 아래 줄 — 휴대폰 두 줄 칸에서 이름이 낱말 가운데서 끊기지 않게 */}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="leading-tight">{t.name}</span>
          <GoalTags t={t} dots />
        </span>
        {rec && (
          <span className="shrink-0 text-amber-500" title="추천">
            ★
          </span>
        )}
        {hot && (
          <span className="shrink-0" title="이번 주 잘 됨">
            🔥
          </span>
        )}
      </button>
    </HoverTip>
  )
}

/** D-560 글 칸 바로 위 — AI 가 함께 쓴 안(1 · 2 · 3안)을 점수와 함께 · 누르면 그 안으로(예전 글은 되돌리기) */
function AltDrafts({ drafts, current, tag, recent, facts, onPick }: { drafts: readonly ThreadDraft[]; current: string; tag: string; recent: readonly ThreadPost[]; facts: string; onPick: (d: ThreadDraft) => void }) {
  return (
    <span className="flex flex-wrap items-center gap-1.5" data-testid="thr-alt">
      <span className="t-sub font-semibold text-slate-700">AI가 쓴 안</span>
      {drafts.map((d, i) => {
        const sc = scorePost({ kind: 'thread', text: d.body, lines: lintThreadPost({ body: d.body, template: d.template, tag, recent, facts }).lines })
        const on = d.body.trim() === current.trim()
        return (
          <button
            key={i}
            type="button"
            onClick={() => onPick(d)}
            aria-pressed={on}
            className={`tap t-sub inline-flex min-h-10 items-center gap-1 rounded-full border px-3 font-semibold ${on ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-slate-300 bg-white text-slate-700 hover:border-brand-300 hover:bg-slate-50'}`}
            data-testid="thr-alt-btn"
            data-on={on ? '1' : '0'}
          >
            {i + 1}안{d.template ? ` · ${d.template}` : ''}
            {sc && <span className={`t-meta font-bold ${sc.pass ? 'text-success-700' : 'text-warning-800'}`}>{sc.score}점</span>}
            {on && <span className="t-meta font-normal">(지금)</span>}
          </button>
        )
      })}
    </span>
  )
}

function AiDraftCard({ n, d, tag, recent, facts, onUse }: { n: number; d: ThreadDraft; tag: string; recent: readonly ThreadPost[]; facts: string; onUse: () => void }) {
  const lint = lintThreadPost({ body: d.body, template: d.template, tag, recent, facts })
  const sc = scorePost({ kind: 'thread', text: d.body, lines: lint.lines })
  const t = d.template ? templateOf(d.template) : undefined
  return (
    <li className="flex min-w-0 flex-col gap-2 rounded-(--radius-control) border border-slate-200 bg-white px-3 py-3" data-testid="thr-ai-draft">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="t-sub font-bold text-slate-900">{n}안</span>
        {t && <Badge tone="brand">{t.key} {t.name}</Badge>}
        <Badge tone={lint.bad ? 'danger' : 'success'}>{lint.chars}자 · 고칠 것 {lint.bad}</Badge>
        {sc && (
          <span className="contents" data-testid="thr-ai-draft-score" data-score={sc.score}>
            <Badge tone={sc.pass ? 'success' : sc.bad ? 'danger' : 'warning'}>{sc.score}점</Badge>
          </span>
        )}
      </div>
      <p className="t-sub max-h-48 overflow-y-auto break-keep whitespace-pre-line text-slate-800">{d.body}</p>
      {d.selfComment && <p className="t-meta break-keep text-slate-500">본인 댓글: {d.selfComment}</p>}
      <Button size="sm" variant="secondary" onClick={onUse} data-testid="thr-ai-use">
        이 글로 고치기
      </Button>
    </li>
  )
}

/* ------------------------------------------------------------------ */
/* ② 기록표                                                            */
/* ------------------------------------------------------------------ */

function RecordsPanel({ store, workspaceId, readOnly, onOpen, onAgain }: { store: Store; workspaceId: string | null; readOnly: boolean; onOpen: (p: ThreadPost) => void; onAgain: (topic: string) => void }) {
  const { showToast } = useToast()
  const today = todayLocalDate()
  // D-1047 글마다 다른 상담 신청 주소로 들어온 업체를 그 글에 — 못 읽으면 손으로 적은 숫자만
  const [came, setCame] = useState<ReadonlyMap<string, PostLeads>>(() => new Map())
  useEffect(() => {
    let alive = true
    listClients(workspaceId).then(
      (list) => alive && setCame(leadsByPost(list)),
      () => undefined,
    )
    return () => {
      alive = false
    }
  }, [workspaceId])
  const counted = useMemo(() => withAutoInquiries(store.posts, came), [store.posts, came])
  const posted = counted.filter((p) => p.status === 'posted')
  const drafts = store.posts.filter((p) => p.status === 'draft')
  const week = postsThisWeek(store.posts, today)
  const recs = templateRecords(counted)
  const scores = posted.map((p) => threadScore(p.stats)).filter((x): x is number => x != null)
  const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null
  const inquiries = posted.reduce((a, p) => a + (p.stats.inquiries ?? 0), 0)
  const best = recs.find((r) => r.scored >= 3)

  if (!store.loaded) return <p className="t-sub text-slate-500">기록을 읽는 중…</p>
  return (
    <div className="flex flex-col gap-4" data-testid="thr-records">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div data-testid="thr-rec-count" className="contents">
          <MetricTile label="올린 글" value={`${posted.length}개`} />
        </div>
        <div data-testid="thr-rec-week" className="contents">
          <MetricTile label="이번 주" value={`${week.length} / 5`} />
        </div>
        <MetricTile label="평균 점수" value={avg == null ? '—' : avg.toLocaleString('ko-KR')} />
        <MetricTile label="문의" value={`${inquiries}건`} />
      </div>
      <Surface className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <HelpHeading help="올린 글의 숫자를 모아 틀마다 평균을 낸 표예요. 점수가 높은 틀을 더 자주 쓰면 돼요." wrapClassName="min-w-[12rem] flex-1" className="t-section break-keep text-slate-900">
            우리 계정에서 되는 틀
          </HelpHeading>
          <Button size="sm" variant="ghost" onClick={() => downloadText(`스레드-기록표-${today}.csv`, `﻿${recordsCsv(counted)}`, 'text/csv')} disabled={!posted.length} title="CSV 파일 — 엑셀에서 열려요" data-testid="thr-rec-csv">
            <Download aria-hidden="true" className="size-4" /> 엑셀로 받기
          </Button>
        </div>
        <p className="t-sub break-keep text-slate-600">점수는 좋아요 1점 · 답글 3점 · 다시 올림(리포스트) 2점 · 공유 3점으로 더해요. 같은 틀로 글이 3개 넘게 쌓이면 우리 계정 숫자를 먼저 믿어요.{best ? ` 지금은 ${best.key} ${josa(best.name, '이/가')} 가장 좋아요.` : ''}</p>
        {recs.length ? (
          <ul className="flex flex-col divide-y divide-slate-100" data-testid="thr-rec-templates">
            {recs.map((r) => (
              <li key={r.key} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2" data-testid="thr-rec-template" data-key={r.key}>
                <span className="t-body min-w-[9rem] flex-1 font-semibold break-keep text-slate-900">
                  <TplName k={r.key} />
                </span>
                <span className="t-sub tabular-nums text-slate-600">{r.posts}개</span>
                <span className="t-sub font-bold tabular-nums text-slate-900">평균 {r.avgScore == null ? '—' : r.avgScore.toLocaleString('ko-KR')}</span>
                <span className="t-sub tabular-nums text-slate-600">조회 {r.avgViews == null ? '—' : r.avgViews.toLocaleString('ko-KR')}</span>
                {r.inquiries > 0 && <Badge tone="brand">문의 {r.inquiries}</Badge>}
                {r.scored < 3 && <Badge>아직 글이 적어요</Badge>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="t-sub rounded-(--radius-control) bg-slate-50 px-3 py-2 break-keep text-slate-600">아직 올린 글이 없어요 — [오늘 쓸 글] 에서 쓰고 [올렸어요] 를 누르면 여기에 쌓입니다.</p>
        )}
      </Surface>
      {posted.length > 0 && (
        <section className="flex flex-col gap-2" aria-label="올린 글">
          <h2 className="t-section break-keep text-slate-900">올린 글 — 숫자 적기</h2>
          <ul className="flex flex-col gap-2" data-testid="thr-rec-list">
            {store.posts.filter((p) => p.status === 'posted').map((p) => (
              <RecordItem key={p.id} p={p} came={leadsOfPost(p, came)} store={store} readOnly={readOnly} onOpen={() => onOpen(p)} onAgain={() => onAgain(plainTopic(p.topic))} showToast={showToast} />
            ))}
          </ul>
        </section>
      )}
      {drafts.length > 0 && (
        <section className="flex flex-col gap-2" aria-label="쓰다 둔 글">
          <h2 className="t-section break-keep text-slate-900">쓰다 둔 글 {drafts.length}</h2>
          <ul className="flex flex-col gap-2" data-testid="thr-rec-drafts">
            {drafts.map((p) => (
              <RecordItem key={p.id} p={p} store={store} readOnly={readOnly} onOpen={() => onOpen(p)} showToast={showToast} />
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function RecordItem({ p, came, store, readOnly, onOpen, onAgain, showToast }: { p: ThreadPost; came?: { leads: number; signed: number }; store: Store; readOnly: boolean; onOpen: () => void; onAgain?: () => void; showToast: ReturnType<typeof useToast>['showToast'] }) {
  const t = p.template ? templateOf(p.template) : undefined
  const score = threadScore(p.stats)
  const put = (part: Partial<ThreadPost> | ((now: ThreadPost) => Partial<ThreadPost>)) =>
    store.patch(p.id, part).then(
      () => true,
      (e: unknown) => {
        showToast(e instanceof Error && e.message ? `저장하지 못했어요 — ${e.message}` : '저장하지 못했어요.')
        return false
      },
    )
  /** D-1074 잘못 눌렀으면 되돌리기 — 예전에는 '올림' 이 되면 다시 되돌릴 길이 없었다 */
  const markPosted = () =>
    void store.patch(p.id, { status: 'posted', postedOn: todayLocalDate() }).then(
      () => showToast('올렸다고 적었어요.', { label: '되돌리기', onClick: () => void put({ status: 'draft', postedOn: '' }) }),
      (e: unknown) => showToast(e instanceof Error ? e.message : '저장하지 못했어요 — 다시 눌러 주세요.'),
    )
  return (
    <li className="flex min-w-0 flex-col gap-2 rounded-(--radius-panel) border border-slate-200 bg-white px-3 py-3 sm:px-4" data-testid="thr-rec-item" data-id={p.id}>
      <div className="flex flex-wrap items-center gap-1.5">
        {p.status === 'posted' ? <Badge tone="success">{p.postedOn.slice(5).replace('-', '/')} 올림</Badge> : <Badge>쓰다 둠</Badge>}
        {weekBadge(p) && <Badge tone="brand">{weekBadge(p)}</Badge>}
        {t && <Badge tone="brand">{t.key} {t.name}</Badge>}
        {p.tag && <Badge>#{p.tag}</Badge>}
        {!!came?.leads && (
          <span className="t-sub font-bold text-brand-700" data-testid="thr-rec-came">
            상담 신청 {came.leads}곳{came.signed > 0 ? ` · 계약 ${came.signed}곳` : ''}
          </span>
        )}
        {!!came?.leads && !!onAgain && !!plainTopic(p.topic) && !readOnly && (
          <button type="button" onClick={onAgain} className="tap t-sub inline-flex min-h-10 items-center rounded-(--radius-control) px-1 font-semibold text-brand-700 hover:underline" data-testid="thr-rec-again">
            비슷한 글 쓰기
          </button>
        )}
        {score != null && (
          <span className="t-sub ml-auto font-bold tabular-nums text-slate-900" data-testid="thr-rec-score">
            점수 {score.toLocaleString('ko-KR')}
          </span>
        )}
      </div>
      <p className="t-body line-clamp-2 font-semibold break-keep text-slate-900">{firstLineOf(p.body)}</p>
      {p.status === 'posted' && <StatInputs keys={STAT_KEYS} values={p.stats} disabled={readOnly} onSet={(k, v) => put((now) => ({ stats: { ...now.stats, [k]: v } }))} testPrefix="thr" />}
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="secondary" onClick={onOpen} data-testid="thr-rec-open">
          열어서 고치기
        </Button>
        {!readOnly && p.status === 'draft' && (
          <Button size="sm" variant="secondary" onClick={markPosted} data-testid="thr-rec-post">
            <Send aria-hidden="true" className="size-4" /> 올렸어요
          </Button>
        )}
        {!readOnly && <DeleteTwice onDelete={() => void store.remove(p.id).catch(() => showToast('지우지 못했어요 — 다시 눌러 주세요.'))} testPrefix="thr-rec" />}
      </div>
    </li>
  )
}

/* ------------------------------------------------------------------ */
/* ③ 틀 23가지                                                          */
/* ------------------------------------------------------------------ */

function LibraryPanel({ onUse }: { onUse: (t: ThreadTemplate) => void }) {
  const [goal, setGoal] = useState<ThreadGoal | ''>('')
  const list = goal ? THREAD_TEMPLATES.filter((t) => t.goals.includes(goal)) : THREAD_TEMPLATES
  return (
    <div className="flex flex-col gap-4" data-testid="thr-library">
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="반응으로 거르기">
        <button type="button" role="radio" aria-checked={goal === ''} onClick={() => setGoal('')} className={chip(goal === '')} data-testid="thr-lib-filter-all">
          전체 {THREAD_TEMPLATES.length}
        </button>
        {GOAL_CHOICES.map((g) => {
          const Icon = g.icon
          return (
            <HoverTip key={g.key} tip={<TipBody title={g.label} body={g.tip} />}>
              <button type="button" role="radio" aria-checked={goal === g.key} onClick={() => setGoal(g.key)} className={toneChip(g.tone, goal === g.key)} data-testid={`thr-lib-filter-${g.key}`}>
                <Icon aria-hidden="true" className="size-4 shrink-0" />
                {g.label}
              </button>
            </HoverTip>
          )
        })}
      </div>
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2" data-testid="thr-lib-list">
        {list.map((t) => (
          <li key={t.key} className="min-w-0">
            <Surface className="flex h-full flex-col gap-2" as="article">
              <div className="flex flex-wrap items-center gap-1.5" data-testid="thr-lib-card" data-key={t.key}>
                <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${TONES[toneOfTemplate(t, goal)].bar}`} />
                <span className={`inline-flex size-8 shrink-0 items-center justify-center rounded-md border font-bold ${TONES[toneOfTemplate(t, goal)].solid}`}>{t.key}</span>
                {/* 태그가 많으면 제목을 짜부라뜨리지 말고 태그가 다음 줄로 — 큰 글자 360 에서 한 줄 2자였다 */}
                <h3 className="t-body min-w-[8em] flex-1 font-bold break-keep text-slate-900">{t.name}</h3>
                {t.few && <Badge>아직 글이 적어요</Badge>}
                <GoalTags t={t} />
              </div>
              {/* D-298 쉽게 말하면 — 카드 맨 위 한 줄(초등학생도) · 예시는 펼쳐서 */}
              <p className={`t-sub flex items-start gap-1.5 rounded-lg px-2.5 py-2 break-keep text-slate-800 ${TONES[toneOfTemplate(t, goal)].soft}`} data-testid="thr-lib-plain">
                <Lightbulb aria-hidden="true" className={`mt-0.5 size-4 shrink-0 ${TONES[toneOfTemplate(t, goal)].icon}`} />
                <span className="min-w-0">{TEMPLATE_EASY[t.key].plain}</span>
              </p>
              {/* D-507 60대+ — 처음에는 이름 · 쉽게 말하면 · [이 틀로 쓰기] 만(23장을 다 펼치면 휴대폰 약 21화면). 틀 모양 · 까닭 · 예시는 [자세히] 안에 그대로 */}
              <details className="group rounded-(--radius-control) border border-slate-200 bg-white px-3 py-2" data-testid="thr-lib-more">
                <summary className="sum-chev tap t-sub cursor-pointer font-semibold text-slate-700">자세히 — 틀 모양 · 까닭 · 예시</summary>
                <div className="mt-2 flex flex-col gap-2">
                  <p className="t-meta break-keep text-slate-600">
                    {t.reaction}
                    {t.median != null ? ` · 보통 점수 ${t.median.toLocaleString('ko-KR')}` : ''}
                  </p>
                  <ol className="t-sub list-decimal pl-5 break-keep text-slate-800">
                    {t.skeleton.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ol>
                  <p className="t-sub break-keep text-slate-700">
                    <b>왜</b> {t.why}
                  </p>
                  {!isMarketingCustomer() && (
                    <p className="t-sub break-keep text-slate-700">
                      <b>우리가 쓰면</b> {t.ours}
                    </p>
                  )}
                  {t.caution && <p className="t-sub break-keep text-warning-800">⚠ {t.caution}</p>}
                  <details className="rounded-(--radius-control) border border-dashed border-slate-300 bg-white px-3 py-2" data-testid="thr-lib-sample">
                    <summary className="sum-chev tap t-sub cursor-pointer font-semibold text-slate-700">짧은 예시 보기</summary>
                    <p className="t-sub mt-1 break-keep whitespace-pre-line text-slate-800">{TEMPLATE_EASY[t.key].sample}</p>
                  </details>
                  {t.example && !isMarketingCustomer() && (
                    <details className="rounded-(--radius-control) bg-slate-50 px-3 py-2">
                      <summary className="sum-chev tap t-sub cursor-pointer font-semibold text-slate-700">우리 버전 예시</summary>
                      <p className="t-sub mt-1 break-keep whitespace-pre-line text-slate-800">{t.example}</p>
                    </details>
                  )}
                </div>
              </details>
              <div className="mt-auto">
                <Button size="sm" variant="secondary" onClick={() => onUse(t)} data-testid="thr-lib-use">
                  이 틀로 쓰기
                </Button>
              </div>
            </Surface>
          </li>
        ))}
        {!goal && (
          <li className="min-w-0">
            <Surface className="flex h-full flex-col gap-2 border-dashed" as="article">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-slate-300 font-bold text-slate-700">{NOT_THIS.key}</span>
                <h3 className="t-body min-w-0 flex-1 font-bold break-keep text-slate-700">{NOT_THIS.name} — 쓰지 않음</h3>
              </div>
              <p className="t-sub break-keep text-slate-600">{NOT_THIS.why}</p>
            </Surface>
          </li>
        )}
      </ul>
      <Surface className="flex flex-col gap-2">
        <h2 className="t-section break-keep text-slate-900">이렇게 말고 → 이렇게</h2>
        <p className="t-sub break-keep text-slate-600">대표님이 정한 원칙 · 넣지 말 것 — 규칙 검사가 이 표대로 알려 드려요.</p>
        <RewriteTable testId="thr-rewrites" />
      </Surface>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Surface className="flex flex-col gap-2">
          <h2 className="t-section break-keep text-slate-900">첫 줄 10가지</h2>
          <ul className="flex flex-col divide-y divide-slate-100" data-testid="thr-first-lines">
            {FIRST_LINES.map((f) => (
              <li key={f.label} className="flex flex-col gap-0.5 py-2">
                <span className="t-sub font-bold break-keep text-slate-900">
                  {f.label} <span className="t-meta font-normal text-slate-500">· {f.note}</span>
                </span>
                <span className="t-sub break-keep text-slate-700">{mkText(f.example)}</span>
              </li>
            ))}
          </ul>
        </Surface>
        <Surface className="flex flex-col gap-2">
          <h2 className="t-section break-keep text-slate-900">끝 방식</h2>
          <ul className="flex flex-col divide-y divide-slate-100" data-testid="thr-endings">
            {ENDINGS.map((e) => (
              <li key={e.key} className="flex items-start gap-2 py-2">
                {e.good ? <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success-700" /> : <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning-700" />}
                <span className="min-w-0">
                  <span className="t-sub font-bold break-keep text-slate-900">{e.label}</span>
                  <span className="t-sub block break-keep text-slate-600">{e.note}</span>
                </span>
              </li>
            ))}
          </ul>
        </Surface>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* ④ 하루 10분                                                          */
/* ------------------------------------------------------------------ */

const ROUTINE_KEY = 'mirae.threads.routine.v1'
const ROUTINE_TONE: Readonly<Record<string, Tone>> = { write: 'sky', answer: 'emerald', expert: 'orange', weekref: 'violet', record: 'rose' }
function readRoutine(today: string): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(ROUTINE_KEY) ?? 'null') as { day?: string; done?: unknown } | null
    if (v && v.day === today && Array.isArray(v.done)) return v.done.filter((x): x is string => typeof x === 'string')
  } catch {
    // 못 읽으면 오늘 처음
  }
  return []
}

function RoutinePanel({ week, readOnly, onWrite, onRecords }: { week: ReturnType<typeof useWeekRef>; readOnly: boolean; onWrite: () => void; onRecords: () => void }) {
  const { showToast } = useToast()
  const today = todayLocalDate()
  const [done, setDone] = useState<string[]>(() => readRoutine(today))
  useEffect(() => {
    try {
      localStorage.setItem(ROUTINE_KEY, JSON.stringify({ day: today, done }))
    } catch {
      // 이번 접속 동안만
    }
  }, [done, today])
  const toggle = (k: string) => setDone((xs) => (xs.includes(k) ? xs.filter((x) => x !== k) : [...xs, k]))
  const plan = todayPlan(today)
  return (
    <div className="flex flex-col gap-4" data-testid="thr-routine">
      <Surface className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="t-section min-w-[12rem] flex-1 break-keep text-slate-900">할 일 — 매일 셋 · 월요일 · 금요일</h2>
          <Badge tone={done.length === ROUTINE.length ? 'success' : 'neutral'}>
            {done.length} / {ROUTINE.length}
          </Badge>
        </div>
        <ul className="flex flex-col gap-1.5" data-testid="thr-routine-list">
          {ROUTINE.map((r) => {
            const on = done.includes(r.key)
            // D-298 때마다 색 — 매일 하늘 · 올린 뒤 초록 · 점심 · 저녁 주황 · 월요일 보라 · 금요일 분홍
            const tone = TONES[ROUTINE_TONE[r.key] ?? 'slate']
            return (
              <li key={r.key}>
                <label className={`tap flex min-h-12 cursor-pointer items-start gap-2.5 rounded-(--radius-control) border px-3 py-2 ${tone.line} ${on ? 'bg-slate-50' : tone.wash}`}>
                  <input type="checkbox" checked={on} onChange={() => toggle(r.key)} className="mt-1 size-5 shrink-0 accent-slate-900" data-testid={`thr-routine-${r.key}`} />
                  <span className="min-w-0 flex-1">
                    <span className={`t-sub font-bold ${tone.ink}`}>
                      {r.when} · {r.min}
                    </span>
                    <span className={`t-sub block break-keep ${on ? 'text-slate-400 line-through' : 'text-slate-700'}`}>{r.what}</span>
                  </span>
                </label>
              </li>
            )
          })}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="primary" onClick={onWrite}>
            <NotebookPen aria-hidden="true" className="size-4" /> 오늘 글 쓰기
          </Button>
          <Button size="sm" variant="secondary" onClick={onRecords}>
            <CalendarCheck aria-hidden="true" className="size-4" /> 기록표
          </Button>
        </div>
      </Surface>
      <WeekRefEditor week={week} readOnly={readOnly} />
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Surface className="flex flex-col gap-2">
          <h2 className="t-section break-keep text-slate-900">주제 태그 인기 글 보기</h2>
          <p className="t-sub break-keep text-slate-600">월요일에 한 번 — 스레드 검색을 새 창으로 열고 반응 좋았던 글 3~5개의 형식만 위 "이번 주 반응 좋았던 형식" 에 적어요. 매일 모을 필요는 없어요.</p>
          <div className="flex flex-wrap gap-1.5">
            {topicTags().map((t) => (
              <a key={t} href={`https://www.threads.com/search?q=${encodeURIComponent(t)}&serp_type=default`} target="_blank" rel="noreferrer noopener" className={`${chip(false)} gap-1`} data-testid="thr-search-link">
                #{t} <ExternalLink aria-hidden="true" className="size-3.5" />
              </a>
            ))}
          </div>
        </Surface>
        <Surface className="flex flex-col gap-2">
          <h2 className="t-section break-keep text-slate-900">다른 사람 글에 다는 전문가 답글</h2>
          <p className="t-sub break-keep text-slate-600">칭찬 한 줄 말고, 정보를 하나 더합니다(하루 3개).</p>
          <p className="t-sub rounded-(--radius-control) bg-slate-50 px-3 py-2 break-keep whitespace-pre-line text-slate-800" data-testid="thr-expert">
            {EXPERT_REPLY}
          </p>
          <div>
            <Button size="sm" variant="secondary" onClick={() => void copyText(EXPERT_REPLY).then((ok) => showToast(ok ? '답글 틀을 복사했어요.' : '복사하지 못했어요.'))}>
              <ClipboardCopy aria-hidden="true" className="size-4" /> 복사
            </Button>
          </div>
        </Surface>
      </div>
      <Surface className="flex flex-col gap-2">
        <h2 className="t-section break-keep text-slate-900">요일 계획 (주 5개)</h2>
        <ul className="flex flex-col divide-y divide-slate-100" data-testid="thr-week">
          {[1, 2, 3, 4, 5].map((d) => {
            const w = WEEK_PLAN[d]
            const on = plan?.day === ['일', '월', '화', '수', '목', '금', '토'][d]
            return (
              <li key={d} className="flex flex-col gap-0.5 py-2">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="t-body font-bold text-slate-900">{['일', '월', '화', '수', '목', '금', '토'][d]}요일</span>
                  <span className="t-sub text-slate-700">{w.label}</span>
                  {on && <Badge tone="brand">오늘</Badge>}
                </span>
                <span className="t-sub break-keep leading-relaxed text-slate-600">
                  <TplNames keys={w.picks} />
                </span>
              </li>
            )
          })}
        </ul>
        <p className="t-meta break-keep text-slate-500">대놓고 영업(V)은 한 달에 한 번. 4주 뒤 기록표의 틀별 평균을 보고 잘 된 틀 비중을 늘립니다.</p>
      </Surface>
    </div>
  )
}

/** D-275 이번 주 잘 터진 형식 — 원문 없이 틀 · 첫 줄 · 끝 방식만(5줄까지) */
function WeekRefEditor({ week, readOnly }: { week: ReturnType<typeof useWeekRef>; readOnly: boolean }) {
  const { showToast } = useToast()
  const [items, setItems] = useState<WeekRefItem[]>(() => week.ref?.items ?? [])
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    if (!dirty) setItems(week.ref?.items ?? [])
  }, [week.ref, dirty])
  const upd = (i: number, part: Partial<WeekRefItem>) => {
    setItems((xs) => xs.map((x, j) => (j === i ? { ...x, ...part } : x)))
    setDirty(true)
  }
  const add = () => {
    setItems((xs) => (xs.length >= WEEK_REF_MAX ? xs : [...xs, { template: 'B', firstLine: '', ending: '', note: '' }]))
    setDirty(true)
  }
  const drop = (i: number) => {
    setItems((xs) => xs.filter((_, j) => j !== i))
    setDirty(true)
  }
  const save = async () => {
    if (saving) return
    setSaving(true)
    try {
      await week.save(items)
      setDirty(false)
      showToast('이번 주 반응 좋았던 형식을 저장했어요 — AI 는 글 하나에만 참고하고, 기본은 우리 공식이에요.')
    } catch (e) {
      showToast(e instanceof Error && e.message ? `저장하지 못했어요 — ${e.message}` : '저장하지 못했어요.')
    } finally {
      setSaving(false)
    }
  }
  const sel = 't-body min-h-12 w-full min-w-0 rounded-(--radius-control) border border-slate-300 bg-white px-2'
  return (
    <Surface className="flex flex-col gap-3" as="section">
      <div className="flex flex-wrap items-center gap-2" data-testid="thr-weekref">
        <h2 className="t-section min-w-[12rem] flex-1 break-keep text-slate-900">이번 주 반응 좋았던 형식</h2>
        <Badge>{mondayOf().slice(5).replace('-', '/')} 주</Badge>
      </div>
      <p className="t-sub break-keep text-slate-600">월요일에 한 번 — 반응 좋았던 글 3~5개의 형식만 적어요(원문 문장은 적지 않아요). 기본은 우리가 정리해 둔 공식이고, AI 는 이 형식을 글 하나에만 참고해요.</p>
      {items.length === 0 && <p className="t-sub rounded-(--radius-control) bg-slate-50 px-3 py-2 break-keep text-slate-600">아직 적은 형식이 없어요.</p>}
      <ul className="flex flex-col gap-2" data-testid="thr-weekref-list">
        {items.map((x, i) => (
          <li key={i} className="grid gap-2 rounded-(--radius-control) border border-slate-200 p-2.5" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 11rem), 1fr))' }} data-testid="thr-weekref-item">
            <label className="flex min-w-0 flex-col gap-0.5">
              <span className="t-sub text-slate-600">틀</span>
              <select value={x.template} onChange={(e) => upd(i, { template: e.target.value as ThreadTemplateKey })} disabled={readOnly} className={sel} data-testid="thr-weekref-template">
                {THREAD_TEMPLATES.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.key} {t.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-w-0 flex-col gap-0.5">
              <span className="t-sub text-slate-600">첫 줄</span>
              <select value={x.firstLine} onChange={(e) => upd(i, { firstLine: e.target.value })} disabled={readOnly} className={sel} data-testid="thr-weekref-first">
                <option value="">(잘 모름)</option>
                {FIRST_LINES.map((f) => (
                  <option key={f.label} value={f.label}>
                    {f.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-w-0 flex-col gap-0.5">
              <span className="t-sub text-slate-600">끝</span>
              <select value={x.ending} onChange={(e) => upd(i, { ending: e.target.value as EndingKind | '' })} disabled={readOnly} className={sel} data-testid="thr-weekref-ending">
                <option value="">(잘 모름)</option>
                {ENDINGS.map((e2) => (
                  <option key={e2.key} value={e2.key}>
                    {e2.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-w-0 flex-col gap-0.5">
              <span className="t-sub text-slate-600">메모(선택)</span>
              <input value={x.note} maxLength={80} onChange={(e) => upd(i, { note: e.target.value })} disabled={readOnly} placeholder="예: 자금 태그 · 답글이 많음" className={sel} data-testid="thr-weekref-note" />
            </label>
            {!readOnly && (
              <div className="flex items-end">
                <Button size="sm" variant="ghost" onClick={() => drop(i)} data-testid="thr-weekref-drop">
                  빼기
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {!readOnly && (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={add} disabled={items.length >= WEEK_REF_MAX} data-testid="thr-weekref-add">
            + 한 줄 더
          </Button>
          <Button variant="primary" onClick={() => void save()} disabled={!dirty || saving || week.failed} data-testid="thr-weekref-save">
            <Save aria-hidden="true" className="size-4" /> 저장
          </Button>
        </div>
      )}
    </Surface>
  )
}
