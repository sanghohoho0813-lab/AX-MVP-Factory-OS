/**
 * 콘텐츠 레이더 (D-194) — 예전 이름 '유튜브 벤치마킹'(D-193). 주소는 그대로 /marketing/youtube.
 *
 * 대표 지시(D-194): "벤치마킹 대시보드 → 실제 콘텐츠 의사결정 엔진. 첫 화면을 열면 '이번 주에 무엇을 찍을까' 가 먼저."
 *  - 탭 넷: 이번 주 찍을 것(첫 화면) · 인기 · 급상승(D-193 순위 판 그대로) · 채널(네 묶음 · 끄기 · 채널 추가) · 분석(D-193 분석 + 내 채널 · 제목 구조).
 *  - D-193 기능은 하나도 빼지 않았다 — 기간 4칸 · 키워드 · 순위 · 급상승 · 채널 현황 · 요일/시간/길이 · 롱폼/쇼츠 · 업로드 주기 ·
 *    내 채널 비교 · 주목 주제 · 제목 아이디어 · CSV · 새로 가져오기 · 키 없음 · 예시 데이터. 자리만 옮기고 접어 두었다(필요할 때 펼침).
 *  - 계산은 모두 규칙(ytBench · ytRadar) — 'AI' 라고 부르지 않는다. 대본 만들기 · 외부 AI 호출은 없다(브리프 복사만).
 *  - 저장(콘텐츠 수첩 · 채널 설정)은 기존 모듈 기록(moduleData) — 작업공간마다 따로. 팀장 화면을 보는 중이면 읽기만.
 *  - D-195: 마케팅 · 브랜딩은 대표(full) 전용 — 팀장(Pilot) · 대표가 팀장 화면으로 볼 때는 메뉴 · 찾기 · 주소 모두 닫힌다
 *    (moduleRegistry ownerOnly · AppShell 의 PilotRouteGuard 한 곳에서). 이 화면 안에서 따로 숨기지 않는다.
 *  - D-195 UX 3.0: 첫 화면은 1순위 하나만 크게 · 받은 때 · 채널 수는 작은 글로 · 비중 가이드는 [추천 기준] 안으로.
 *  - D-231: 마케팅 · 브랜딩(/marketing)을 누르면 바로 이 화면. 목차 한 줄에 '내 콘텐츠'(일정 · 체크리스트 · 예전 콘텐츠 수첩) ·
 *    홍보 글 만들기 · 홈페이지 만들기까지(MarketingTabs). 후보 카드마다 미래AI랩 관점 상자 + 이번 주 찍기 키트.
 *  - D-251 대표 "첫 화면에 너무 많이 보인다 · 이번 주 키워드 단추만 · 누르면 유튜브 대본부터 릴스 · 블로그까지 한 번에":
 *    첫 화면 = 이번 주 키워드 단추(KeywordHome) + 직접 주제 한 줄. 누르면 ?pack=키 — 콘텐츠 묶음(PackView · 대표는 AI 가 세 갈래 동시에).
 *    1순위 이유 · 관련 영상 · 시장 신호 · AI 도우미 · 새로 가져오기 · CSV · 채널 설계 기준은 아래 [자세히 보기] 한 곳에(지운 것 없음).
 */
import { answerText } from '../../services/aiAssist/answerText'
import { AiAssist, type AssistActionResult, type AssistCtx, type AssistItemAction, type AssistResultAction } from '../../components/ai/AiAssist'
import { radarBundle } from '../../services/aiAssist/marketingBuilders'
import { refKind } from '../../services/aiAssist/actions'
import type { AssistItem } from '../../services/aiAssist/client'
import { shootKit } from '../../services/marketing/shootKit'
import { todayLocalDate } from '../../lib/appClock'
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronDown, ClipboardCopy, Download, ExternalLink, Eye, Flame, Hash, MonitorPlay, PlayCircle, RefreshCw, Rocket, SlidersHorizontal, Smartphone, TriangleAlert, UserRound } from 'lucide-react'
import { PageHeader } from '../../components/ui/PageHeader'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/primitives'
import { Fold, HintTip, foldAllOpen, openFold } from '../../components/ui/fold'
import { hintFor } from '../../content/sectionHints'
import { useToast } from '../../components/ui/toastContext'
import { downloadText } from '../../components/consulting/studioParts'
import { copyText } from '../../lib/copyText'
import { WorkspaceScope } from '../../components/workspace/WorkspaceScope'
import { useViewingPilot } from '../../auth/osAccess'
import { useYtFeed } from '../../services/marketing/ytFeed'
import { mergeFeeds, useYtExtra } from '../../services/marketing/ytExtra'
import { useIdeas, useRadarPrefs } from '../../services/marketing/useRadarStore'
import { particle, quoted as q } from '../../lib/josa'
import { IDEA_STATUS_LABEL, SCRIPT_MAX, aiPlanInput, briefOf, confirmInput, customIdea, ideaFromOpportunity, type ChannelBrief, type ContentIdea, type IdeaInput, type IdeaStatus, type MakeCheckId, type RadarPrefs } from '../../services/marketing/radarStore'
import { cleanTopic, customSource, packSourceOf, packText, type ContentPack, type PackSource } from '../../services/marketing/contentPack'
import { openPackSync, packAiVersion, packDoneKeys, subscribePackAi } from '../../services/marketing/packAi'
import { openKitSync, type KitAi } from '../../services/marketing/kitAi'
import { originMemo, originOf, type KitScript } from '../../services/marketing/kitScript'
import { interestTopics, wantsAi } from '../../services/marketing/interests'
import { openStudySync } from '../../services/marketing/videoStudyRun'
import { useMarketingAiOn } from '../../auth/ownerAiAccess'
import {
  PERIOD_HINT,
  PERIOD_LABEL,
  boardOf,
  byHour,
  byLength,
  byWeekday,
  analysisAnswer,
  bestOf,
  compareMine,
  dateKo,
  extractKeywords,
  extractTopics,
  fmt,
  formatByChannel,
  isRising,
  periodVideos,
  prepareFeed,
  shortNum,
  uploadCadence,
  videosCsv,
  withoutOwnerChannel,
  type GroupStat,
  type Prepared,
  type Topic,
  type YtPeriod,
  type YtType,
  type YtVideo,
} from '../../services/marketing/ytBench'
import { isMarketingCustomer, mkText } from '../../services/marketing/persona'
import {
  SIDE_MAX,
  aiKeywordBoard,
  aiWorkflowSignals,
  breakoutVideos,
  domainSignals,
  groupOf,
  hotPatterns,
  isCoreKeyword,
  isNoiseKeyword,
  myChannelStats,
  newAiKeywords,
  opportunityLabel,
  radarPlan,
  radarVideos,
  ratioLine,
  risingTopics,
  sideBreakouts,
  type Opportunity,
  type RadarVideo,
} from '../../services/marketing/ytRadar'
import { PlanView, type FocusData, type OppCard } from './radar/PlanView'
import { IconChip, VideoDetail, VideoRow } from './radar/RadarParts'
import { KeywordHome, ResumeCard, type HomeKeyword, type HomeResume } from './radar/KeywordHome'
import { MkAsk } from './radar/MkAsk'
import { ChatStartGate, PageChat } from '../../components/chat/PageChat'
import { useChatAutoOpen } from '../../lib/useChatFirst'
import { MkStart } from './radar/MkStart'
import { MkPath } from './radar/MkPath'
import type { MkRoute } from '../../services/marketing/mkAsk'
import { useGrantFeed } from '../../services/grants/grantFeed'
import { FIXED_TOPIC_IDS, fixedKeywords, fixedPackSource, fixedTopicVideos, withFixedVideos, readWeekLog, rememberWeek, weekChange, weekWindow, writeWeekLog } from '../../services/marketing/noticeKeywords'
import { PackView } from './radar/PackView'
import { WeekView } from './radar/WeekView'
import { WeekProjects } from './radar/WeekProjects'
import { brandPicks, briefCores } from '../../services/marketing/brandAngle'

import { readBrandChoice, withoutDisabled, writeBrandChoice } from '../../services/marketing/hotPicks'
import { weekRequests, weekSetup, weekStart } from '../../services/marketing/weekPlan'
import { afterTopicRules } from '../../services/marketing/topicFacts'
import { openWeekSync, startWeekAi, subscribeWeek, weekSaved, weekSync, weekVersion } from '../../services/marketing/weekRun'
import { Peek, PeekProvider } from './radar/EvidencePeek'
import { ChannelManager } from './radar/ChannelManager'
import { MakeView } from './radar/MakeView'
import { AllMade } from './radar/AllMade'
import { BriefCard } from './radar/BriefCard'
import { LookTabs, MarketingTabs, RADAR_VIEWS, isLookView, type RadarView } from '../../tools/marketing/MarketingTabs'
import { usePageCrumbs } from '../../lib/crumbStore'
import { HotPatternsCard, MyChannelCard } from './radar/AnalysisExtras'
import { rememberWeekTopics } from '../../services/marketing/quickStart'
import { topicLabels } from '../../services/marketing/myTopics'
import { fixedIdOf, weekTopicSource } from '../../services/marketing/weekTopics'
import { useWeekTopics } from './useWeekTopics'
import { WeekTopicRow } from './radar/WeekTopicRow'
import { ScreenGuide } from '../../tools/marketing/ScreenGuide'
import { InPageTools, MENU_ROW, useInPageTools } from '../../components/layout/PageTools'
import { madeResume } from '../../services/marketing/allMade'
import { listShortPosts, type ShortPost } from '../../services/marketing/shorts'
import { listThreadPosts, type ThreadPost } from '../../services/marketing/threads'

/** D-231 탭(목차)은 MarketingTabs — 이번 주 찍을 것 · 인기 · 급상승 · 채널 · 분석 · 내 콘텐츠 + 홍보 글 · 홈페이지 */
type View = RadarView
// 롱폼 · 쇼츠 고르기 칸(인기 탭) — 고른 칸은 레이더 색(빨강)
// D-478 고른 칸은 흰 칸 + 그림자(빨간 그라데이션 대신 — 빨강은 주의 · 늦음만)
const seg = (on: boolean) => `tap t-sub inline-flex flex-1 items-center justify-center gap-1.5 rounded-[8px] px-2 py-2 font-semibold whitespace-nowrap sm:px-3 ${on ? 'bg-white text-slate-900 shadow-(--shadow-card) ring-1 ring-slate-200' : 'text-slate-600 hover:bg-white/70'}`
const NO_INTERESTS: readonly string[] = []
const PERIODS: YtPeriod[] = ['week', 'month', 'year', 'shorts']
const TOP_NS = [20, 30, 40, 60]
/** D-630 인기 영상 — 들어왔을 때 보이는 편 수(1 · 2 · 3위 · 나머지는 [나머지 n편 더 보기]) */
const TOP_FIRST = 3


/**
 * D-253 대표 "관련 영상이 더 나왔으면" — 대표 벤치마킹(평소보다 잘된 것) 먼저, 같은 주제 30일 영상을 평소 대비 배수 순으로 이어 8편까지.
 */
function relatedVideos(o: { benchmarks: readonly RadarVideo[]; cluster: { hits: readonly RadarVideo[] } }): RadarVideo[] {
  const seen = new Set<string>()
  const out: RadarVideo[] = []
  const byRatio = [...o.cluster.hits].sort((a, b) => (b.ratio ?? 0) - (a.ratio ?? 0))
  for (const v of [...o.benchmarks, ...byRatio]) {
    if (seen.has(v.id) || v.mine) continue
    seen.add(v.id)
    out.push(v)
    if (out.length >= 8) break
  }
  return out
}

export default function YoutubeBenchPage() {
  return <WorkspaceScope>{(ctx) => <RadarPage workspaceId={ctx.workspaceId} />}</WorkspaceScope>
}

function viewOf(raw: string | null): View {
  if (raw === 'ideas') return 'analysis' // D-193 '콘텐츠 추천' 주소 → 분석 탭(단어로 본 주목 주제)
  if (raw === 'notebook') return 'make' // D-231 예전 콘텐츠 수첩 → 내 콘텐츠
  return (RADAR_VIEWS.some((v) => v.key === raw) ? raw : 'plan') as View
}


/** D-239 탭마다 AI 도우미 질문 — 대표 지시: 이번 주 찍을 것 TOP5 · 벤치마킹 · 인기 급상승 참고 · 내 콘텐츠 자세히 */
const RADAR_ASSIST: Record<string, string[]> = {
  plan: ['radar.top5', 'radar.view', 'bench.copy'],
  top: ['rising.ref', 'rising.shorts', 'bench.why'],
  channels: ['bench.why', 'bench.copy', 'radar.top5'],
  analysis: ['bench.why', 'bench.copy', 'radar.top5'],
  make: ['mine.detail', 'mine.next', 'radar.top5'],
}

/** D-241 기획이 나오는 질문 — 답 한 줄마다 [내 콘텐츠에 담기] · [이 기획으로 대본 끝까지] */
const PLAN_ASSISTS = new Set(['radar.top5', 'radar.view', 'bench.copy', 'rising.shorts', 'rising.ref', 'mine.next'])
const ideaHref = (id: string) => `/marketing?view=make&idea=${encodeURIComponent(id)}`

/** D-507 탭마다 '이 화면은' 한 줄 — 무엇을 해 주는 곳인지 · 무엇을 누르면 어떻게 되는지(쉬운 말) */
// D-627 한 줄은 짧게(30자 안) — 더 긴 설명은 ?(tip)
const RADAR_GUIDE: Record<Exclude<View, 'plan'>, { what: string; tip?: string; steps?: string[] }> = {
  top: { what: '요즘 많이 본 남의 영상이에요.', tip: '남의 유튜브에서 요즘 많이 본 영상을 모아 보여 줘요. 제목을 누르면 왜 잘됐는지 · 영상 정보가 열려요.' },
  channels: { what: '주제를 고를 때 보는 유튜브 채널이에요.', tip: '이번 주 주제를 고를 때 살펴보는 유튜브 채널 목록이에요. 평소엔 그대로 두셔도 되고, 보고 싶은 채널이 있으면 [+ 채널 추가] 로 더해요.' },
  analysis: { what: '잘된 영상의 요일 · 시간 · 길이예요.', tip: '참고 채널 영상이 어느 요일 · 몇 시 · 몇 분 길이일 때 잘됐는지 보여 줘요. 우리 영상 올릴 때 · 길이를 정할 때 보세요.' },
  make: { what: '만든 대본 · 글이 모두 모이는 곳이에요.', steps: ['하나 누르기', '찍고 · 올리기', '[게시 완료] 누르기'] },
}

function RadarPage({ workspaceId }: { workspaceId: string | null }) {
  const yt = useYtFeed()
  const { showToast } = useToast()
  const readOnly = useViewingPilot() !== null
  const { prefs, ready: prefsReady, failed: prefsFailed, reload: reloadPrefs, update: updatePrefs } = useRadarPrefs(workspaceId, readOnly)
  /** D-222 설정을 아직 못 읽었으면 바꾸지 않는다(빈 설정으로 덮지 않게) */
  const prefsBlocked = () => (prefsReady ? false : (showToast(prefsFailed ? '채널 · 추천 설정을 읽지 못했습니다 — 위의 [다시 읽기] 를 누른 뒤 바꿔 주세요.' : '설정을 읽는 중입니다 — 잠시 뒤 다시 눌러 주세요.'), true))
  const notebook = useIdeas(workspaceId, readOnly)
  const [extraKey, setExtraKey] = useState(0)
  const addedIds = useMemo(() => (yt.sample ? [] : prefs.added.map((a) => a.id)), [yt.sample, prefs.added])
  const extra = useYtExtra(addedIds, extraKey, yt.feed?.fetchedAt ?? '')
  const [params, setParams] = useSearchParams()
  const view = viewOf(params.get('view'))
  // D-511 첫 화면(주소에 view · pack · week 가 없을 때) = 대화창 + 살펴보기 · 만들기 목록만. 이번 주 찍을 것(키워드 판)은 ?view=plan
  const location = useLocation()
  // 예전 주소 /marketing/youtube(콘텐츠 레이더)는 그대로 이번 주 찍을 것 — 첫 화면(대화창)은 /marketing 만
  const firstScreen = /^\/marketing\/?$/.test(location.pathname) && !params.get('view') && !params.get('pack') && params.get('week') !== '1'
  // D-235 경로 줄 끝에 지금 보는 탭(영업 › 마케팅 · 브랜딩 › 콘텐츠 레이더 › 이번 주 찍을 것) — 첫 화면은 꼬리 없음
  // D-560 남의 인기 영상(인기 영상 · 참고 채널 · 올리는 때 · 길이)은 두 칸 — '남의 인기 영상 › 참고 채널'
  usePageCrumbs(firstScreen ? [] : isLookView(view) ? [{ label: '지금 뜨는 영상', to: '/marketing?view=top' }, { label: RADAR_VIEWS.find((v) => v.key === view)?.label ?? '' }] : [{ label: RADAR_VIEWS.find((v) => v.key === view)?.label ?? '' }])
  const period = (PERIODS.includes(params.get('p') as YtPeriod) ? params.get('p') : 'week') as YtPeriod
  const kw = params.get('kw') ?? ''
  const [type, setType] = useState<YtType>('all')
  const [channel, setChannel] = useState('')
  const [topN, setTopN] = useState(30)
  const [detail, setDetail] = useState<RadarVideo | null>(null)
  // D-251 이번 주 키워드 하나 → 콘텐츠 묶음(?pack=키 · 직접 쓴 주제는 custom:주제)
  const packKey = view === 'plan' ? (params.get('pack') ?? '') : ''
  // D-346 1주일치 한 번에(?week=1) — 이번 주 키워드 1~3위로 롱폼 1 · 릴스/쇼츠 3 · 스레드 7
  const weekOn = view === 'plan' && !packKey && params.get('week') === '1'
  // D-350 내 콘텐츠의 '1주일치 묶음' 에서 연 주(지난 주도) — 뒤로 가면 내 콘텐츠로
  const weekStartParam = /^\d{4}-\d{2}-\d{2}$/.test(params.get('start') ?? '') ? (params.get('start') ?? '') : ''
  const weekFromMake = params.get('from') === 'make'
  const navigate = useNavigate()
  // SAAS-2 고객도 서버가 마케팅을 열었으면 묶음 AI 를 쓴다(사용량 장부로 셈) — 대표 판정은 그대로
  const mkAi = useMarketingAiOn()
  // 묶음 화면이 다시 그려질 때마다 규칙 초안을 새로 만들지 않게(채널 설계 기준이 바뀔 때만)
  const brief = useMemo(() => briefOf(prefs), [prefs])
  // 첫 화면 'AI로 써 둠' — 첫 화면에 있는 동안 도착한 AI 답도 바로
  const aiVersion = useSyncExternalStore(subscribePackAi, packAiVersion)
  const aiDone = useMemo(() => packDoneKeys(), [aiVersion, packKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const setParam = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    setParams(next, { replace: true })
  }

  const groupsOfAdded = useMemo(() => Object.fromEntries(prefs.added.map((a) => [a.id, a.group])), [prefs.added])
  // SAAS-2 고객 계정은 대표 채널을 '내 채널' 로 보지 않는다(채널 · 영상에서 뺌)
  const customer = isMarketingCustomer()
  const fullFeed = useMemo(() => {
    const merged = yt.feed ? mergeFeeds(yt.feed, extra.feed, groupsOfAdded) : null
    return merged && customer ? withoutOwnerChannel(merged) : merged
  }, [yt.feed, extra.feed, groupsOfAdded, customer])
  const feed = useMemo(() => (fullFeed ? withoutDisabled(fullFeed, prefs.overrides) : null), [fullFeed, prefs.overrides])
  const prepared = useMemo(() => (feed ? prepareFeed(feed) : null), [feed])
  // D-295 고정 키워드 주제(정책자금 · 고용지원금 · 인증 · 지원금 · 지원사업)는 이번 주 키워드 후보에서 뺀다 — 늘 따로 보인다
  // D-558 계정마다 고른 관심 분야 → 그 분야 주제가 '이번 주 뜨는 주제' 맨 앞
  const interestIds = useMemo(() => interestTopics(prefs.interests ?? []), [prefs.interests])
  // D-564 대표가 아닌 계정 — AI 쪽 관심 분야를 스스로 고르지 않았으면 이번 주 주제는 '경제 · 경영' 축에서만(대표 기본값인 AI · AX 주제를 넣지 않는다)
  const marketOnly = customer && !wantsAi(prefs.interests ?? [])
  const opts = useMemo(() => ({ overrides: prefs.overrides, mix: prefs.mix, muted: prefs.muted, fixedTopics: FIXED_TOPIC_IDS, interests: interestIds, marketOnly }), [marketOnly, prefs.overrides, prefs.mix, prefs.muted, interestIds])
  const rvideos = useMemo(() => (prepared ? radarVideos(prepared, opts) : []), [prepared, opts])
  const rvById = useMemo(() => new Map(rvideos.map((v) => [v.id, v])), [rvideos])
  // D-232 내 콘텐츠 성과 — 레이더가 이미 받은 내 채널 영상만(유튜브를 더 부르지 않음)
  const mineVideos = useMemo(() => rvideos.filter((v) => v.mine), [rvideos])
  const rawPlan = useMemo(() => (prepared ? radarPlan(prepared, opts, rvideos) : null), [prepared, opts, rvideos])
  // D-351 이번 주 후보를 채널 설계 기준의 본업으로 — AI 주제는 늘 본업으로 이은 제목 · 첫 문장 · 관점(규칙). 칩으로 고른 본업은 이 브라우저에 기억
  const [brandChoice, setBrandChoice] = useState<ReadonlyMap<string, string>>(() => readBrandChoice())
  const cores = useMemo(() => briefCores(brief), [brief])
  const plan = useMemo(() => (rawPlan ? { ...rawPlan, picks: brandPicks(rawPlan.picks, brief, brandChoice) } : null), [rawPlan, brief, brandChoice])
  const chooseCore = (key: string, core: string) =>
    setBrandChoice((m) => {
      const next = new Map(m)
      next.set(key, core)
      writeBrandChoice(next)
      return next
    })
  const rising = useMemo(() => (prepared && plan ? risingTopics(prepared, rvideos, plan.clusters) : []), [prepared, rvideos, plan])
  const breakouts = useMemo(() => breakoutVideos(rvideos), [rvideos])
  // D-197 — 경제 · 경영 · AI 신호판 · AI 핵심 키워드 · 새 AI 키워드 후보 · 사이드 급상승(새 AI 키워드 영상은 사이드에서 뺀다)
  const focus = useMemo<FocusData | null>(() => {
    if (!prepared || !plan) return null
    const fresh = newAiKeywords(prepared, rvideos)
    return {
      domains: domainSignals(plan.clusters),
      aiKeywords: aiKeywordBoard(rvideos),
      workflow: aiWorkflowSignals(plan.clusters),
      fresh,
      side: sideBreakouts(rvideos, 14, SIDE_MAX, fresh.map((k) => k.word)),
    }
  }, [prepared, plan, rvideos])
  const loading = yt.status === 'loading'
  const assistBuild = useCallback(
    () => radarBundle({ today: todayLocalDate(), view, plan, rising, breakouts, videos: rvideos, ideas: notebook.ideas, mine: mineVideos, brief: prefs.brief }),
    [view, plan, rising, breakouts, rvideos, notebook.ideas, mineVideos, prefs.brief],
  )
  // D-241 답의 후보 번호(o#) → 레이더 후보(같은 주제 줄에 합치고 · 찍기 키트를 대본 자료로)
  const oppByKey = useMemo(() => new Map((plan?.picks ?? []).map((o) => [o.key, o])), [plan])
  // D-616 뜨는 주제 줄의 '제작 예정' 표시 · [이번 주로 확정] 단계(내 콘텐츠 줄 단계)
  const oppStatus = useMemo(() => new Map(notebook.ideas.map((i) => [i.key, i.status])), [notebook.ideas])
  const packOpp = packKey && !packKey.startsWith('custom:') ? (oppByKey.get(packKey) ?? null) : null
  // D-295 고정 키워드 다섯(정책자금 · 고용지원금 · 기업인증 · 정부지원금 · 정부지원사업) — 늘 따로. 이번 주 새 공고 수(기업마당 · 매일 아침 9시)는 칩으로
  const grants = useGrantFeed()
  const today = todayLocalDate()
  const fixedKeys = useMemo(() => fixedKeywords(grants.notices, today), [grants.notices, today])
  const packFixed = packKey.startsWith('notice:') ? (fixedKeys.find((k) => k.key === packKey) ?? null) : null
  // D-560 고정 주제 관련 영상 — 레이더가 그 주제로 분류한 최근 30일 영상(평소보다 잘된 순 · 최대 8편)
  const fixedVideos = useMemo(() => new Map(fixedKeys.map((k) => [k.key, fixedTopicVideos(plan?.clusters ?? [], k)])), [fixedKeys, plan])
  const fixedSource = (k: (typeof fixedKeys)[number]) => {
    const src = fixedPackSource(k, today)
    return src ? withFixedVideos(src, fixedVideos.get(k.key) ?? []) : null
  }
  const packSource = useMemo<PackSource | null>(() => {
    if (packKey.startsWith('custom:')) return customSource(packKey.slice(7))
    if (packFixed) return fixedSource(packFixed)
    return packOpp ? packSourceOf(packOpp) : null
  }, [packKey, packOpp, packFixed, today, fixedVideos]) // eslint-disable-line react-hooks/exhaustive-deps
  const weekTopics = useWeekTopics({ workspaceId, today, start: weekStart(today), customer, interests: prefs.interests ?? NO_INTERESTS, prefsReady, pick: prefs.weekPick })
  // D-346 1주일치 주제 — 이번 주 키워드 1~3위(모자라면 고정 키워드)
  // D-348 짝 셋 — 본업(고정 키워드 · 이번 주 새 공고 많은 순) × 미끼(이번 주 AI 흐름)
  const weekPlanSetup = useMemo(
    () =>
      weekSetup(
        (plan?.picks ?? []).map(packSourceOf),
        fixedKeys.map((k) => ({ source: fixedSource(k), fresh: k.fresh.length })).filter((x): x is { source: PackSource; fresh: number } => !!x.source),
        weekStart(today),
        {
          // D-1132 내 분야 · 내 고객이 물은 것 · 직접 고른 주제가 있으면 그것을 본업 자리에
          own: weekTopics.list
            .map((t) => weekTopicSource(t, weekTopics.asked, (name) => {
              // 직접 적은 글('정책자금 이자 낮추기')은 그대로 — 목록의 이름만 이번 주 새 공고가 든 재료로
              const k = fixedKeys.find((x) => x.label === name) ?? (weekTopics.choices.some((c) => c.topic === name) ? fixedKeys.find((x) => x.topicId === fixedIdOf(name)) : undefined)
              return k ? fixedSource(k) : null
            }))
            .filter((x): x is PackSource => !!x),
          noAi: marketOnly,
        },
      ),
    [plan, fixedKeys, today, fixedVideos, weekTopics.list, weekTopics.asked, weekTopics.choices, marketOnly], // eslint-disable-line react-hooks/exhaustive-deps
  )
  /** D-1132 정부 돈 일을 하지 않는 구독 고객 · 팀장 — '우리 본업 주제' 다섯(정책자금 · 지원금 · 인증 …) 대신 내 분야 */
  const myHome = useMemo(() => {
    const labels = topicLabels(weekTopics.home.map((c) => c.topic), weekTopics.home)
    return weekTopics.home.map((c, i) => ({ topic: c.topic, label: labels[i] }))
  }, [weekTopics.home])
  /** D-1132 이번 주 주제 줄 — 첫 화면의 1주일치 단추 아래 · 1주일치 화면의 머리 안 */
  const weekTopicRow = weekTopics.ready ? (
    <WeekTopicRow
      topics={weekPlanSetup.pairs.map((p) => p.core.topic)}
      choices={weekTopics.choices}
      picked={weekTopics.picked}
      readOnly={readOnly}
      onSave={(topics) => {
        if (prefsBlocked()) return Promise.resolve(false)
        const { weekPick: _old, ...rest } = prefs
        void _old
        return savePrefs(topics.length ? { ...rest, weekPick: { start: weekStart(today), topics } } : rest)
      }}
    />
  ) : null
  const weekVer = useSyncExternalStore(subscribeWeek, weekVersion)
  const weekDone = useMemo(() => !!weekSaved(weekStart(today)), [weekVer, today]) // eslint-disable-line react-hooks/exhaustive-deps
  // D-507 첫 화면 '지난번 하던 것' — 세 형식(긴 영상 · 릴스/틱톡 · 스레드)에서 아직 올리지 않은 가장 최근 것 · 이번 달 올린 수(계속 쓰기 쉽게)
  //  릴스 · 스레드 목록은 첫 화면에서만 한 번 읽는다(못 읽으면 긴 영상만으로)
  const [snsMade, setSnsMade] = useState<{ shorts: ShortPost[]; threads: ThreadPost[] } | null>(null)
  const homeView = view === 'plan' && !params.get('pack') && params.get('week') !== '1'
  useEffect(() => {
    if (!homeView || readOnly || snsMade) return
    let alive = true
    void Promise.all([listShortPosts(workspaceId).catch(() => [] as ShortPost[]), listThreadPosts(workspaceId).catch(() => [] as ThreadPost[])]).then(([shorts, threads]) => alive && setSnsMade({ shorts, threads }))
    return () => {
      alive = false
    }
  }, [homeView, readOnly, snsMade, workspaceId])
  const resume = useMemo<HomeResume | null>(() => madeResume(notebook.ideas, snsMade?.shorts ?? [], snsMade?.threads ?? [], today), [notebook.ideas, snsMade, today])
  // D-349 1주일치 — 열 때 클라우드와 맞추고(휴대폰에서 만든 주도 여기서) · 목록으로 모은 뒤 내 콘텐츠를 다시 읽는다
  const weekSyncNow = useMemo(() => weekSync(weekStart(today)), [weekVer, today]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // D-514 콘텐츠 묶음 AI 결과 · D-515 '이렇게 찍으세요' AI 추천 · D-516 영상 대본 · 우리 버전도 같이 맞춘다(팀장 화면 보기에서는 올리지 않음)
    const aiSync = (ws: string | null) => {
      void openPackSync(ws)
      void openKitSync(ws)
      void openStudySync(ws)
    }
    if (readOnly) {
      aiSync(null)
      return
    }
    void openWeekSync(workspaceId, weekStart(todayLocalDate()))
    aiSync(workspaceId)
    // D-350 다른 기기에서 만든 것 — 이 창으로 돌아올 때마다 다시 맞춘다(새로 고치지 않아도 휴대폰에서 만든 주가 PC 에 뜬다)
    let last = Date.now()
    const again = () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < 15_000) return
      last = Date.now()
      void openWeekSync(workspaceId, weekStart(todayLocalDate()))
      aiSync(workspaceId)
    }
    // D-514 인터넷이 다시 되면 못 올린 AI 글을 올린다
    const online = () => aiSync(workspaceId)
    document.addEventListener('visibilitychange', again)
    window.addEventListener('focus', again)
    window.addEventListener('online', online)
    return () => {
      document.removeEventListener('visibilitychange', again)
      window.removeEventListener('focus', again)
      window.removeEventListener('online', online)
    }
  }, [workspaceId, readOnly])
  useEffect(() => {
    if (weekSyncNow.state === 'done' && weekSyncNow.idea > 0) void notebook.reload()
  }, [weekSyncNow.state, weekSyncNow.idea]) // eslint-disable-line react-hooks/exhaustive-deps
  /** 첫 화면 단추 → 1주일치(AI 를 부를 수 있으면 두 번 눌러 확인한 뒤 여섯 갈래를 바로) */
  const openWeek = (startAi: boolean) => {
    const labels = weekPlanSetup.pairs.map((p) => p.label)
    if (startAi && mkAi && !readOnly && labels.length) void afterTopicRules(labels, today, () => startWeekAi(weekStart(today), labels, weekRequests(weekPlanSetup, brief, today), { ws: workspaceId }))
    const next = new URLSearchParams(params)
    next.delete('view')
    next.delete('pack')
    next.set('week', '1')
    setParams(next, { state: { mkHome: true } })
    window.scrollTo({ top: 0 })
  }
  const closeWeek = () => {
    if ((location.state as { mkHome?: boolean } | null)?.mkHome) navigate(-1)
    else if (weekFromMake) navigate('/marketing?view=make')
    else setParam({ week: '', start: '', from: '', wt: '' })
  }
  /** D-350 내 콘텐츠 '1주일치 묶음' 카드 → 그 주 1주일치 화면(뒤로 가면 내 콘텐츠) */
  const openProject = (start: string) => {
    navigate(`/marketing?week=1&start=${start}&from=make`)
    window.scrollTo({ top: 0 })
  }
  /** 이 묶음이 담긴 내 콘텐츠 줄 — 직접 쓴 주제는 '내 콘텐츠' 탭에서 같은 이름으로 담은 줄도(키가 달라도) */
  const ideaOfPack = (key: string, topic: string, custom: boolean) => notebook.ideas.find((i) => i.key === key) ?? (custom ? notebook.ideas.find((i) => i.topic.trim() === topic.trim()) : undefined)
  const packIdea = packSource ? (ideaOfPack(packSource.key, packSource.topic, packSource.custom) ?? null) : null
  /** 키워드 단추 → 묶음(뒤로 가기로 첫 화면에 돌아오게 기록을 하나 쌓는다) */
  const openPack = (key: string) => {
    const next = new URLSearchParams(params)
    next.delete('view')
    next.set('pack', key)
    setParams(next, { state: { mkHome: true } })
    window.scrollTo({ top: 0 })
  }
  const closePack = () => {
    if ((location.state as { mkHome?: boolean } | null)?.mkHome) navigate(-1)
    // D-511 바로 들어온 묶음 — 첫 화면(대화창)이 아니라 이번 주 키워드 판으로
    else setParam({ pack: '', view: 'plan' })
  }

  // D-295 이번 주 키워드 = 벤치마킹 유튜브에서 실제로 뜨는 주제만(레이더 후보 10개 · 고정 키워드 주제는 빠짐)
  const homeData = useMemo<{ list: HomeKeyword[] } | null>(() => (plan ? { list: plan.picks.map((o) => ({ key: o.key, topic: o.topic, axis: o.axis, topicId: o.topicId })) } : null), [plan])
  const fixedHome = useMemo<HomeKeyword[]>(() => fixedKeys.map((k) => ({ key: k.key, topic: k.label, sub: k.sub, axis: 'market', topicId: k.topicId, notice: true, note: k.note, videos: fixedVideos.get(k.key)?.length ?? 0 })), [fixedKeys, fixedVideos])
  // D-267 지난주와 비교 — 주마다 첫 목록을 이 브라우저에 적어 두고 새로 들어온 키워드에 '새로'
  const homeKeyIds = useMemo(() => (homeData?.list ?? []).map((k) => k.key).join('|'), [homeData])
  const [lastWeek, setLastWeek] = useState<string[] | null>(null)
  useEffect(() => {
    if (!prepared || !homeKeyIds) return
    const { log, last } = rememberWeek(readWeekLog(), today, homeKeyIds.split('|'))
    writeWeekLog(log)
    setLastWeek(last)
  }, [prepared, homeKeyIds, today])
  // MUX-2 이번 주 키워드를 스레드 · 릴스 · 틱톡 쓰기의 주제 칩으로 — 예시 데이터(유튜브 연결 전)는 두지 않는다(고정 키워드는 뒤에)
  const homeTopics = useMemo(() => [...(homeData?.list ?? []).map((k) => k.topic), ...fixedHome.map((k) => k.topic)].join('|'), [homeData, fixedHome])
  useEffect(() => {
    if (!prepared || yt.sample || !homeTopics) return
    rememberWeekTopics(homeTopics.split('|'), today)
  }, [prepared, yt.sample, homeTopics, today])
  const homeKeys = homeData ? homeData.list : null
  // 이름표가 없는 키(예전 주제 · 지운 주제)는 앞머리('market:')를 떼고
  const change = useMemo(() => weekChange((homeData?.list ?? []).map((k) => k.key), lastWeek, (key) => opportunityLabel(key).label.replace(/^[a-z]+:/, '')), [homeData, lastWeek])
  /** D-267 묶음 머리 '이번 주 키워드 n번' — 첫 화면에 보인 번호 그대로 · 고정 키워드는 -1 · 목록 밖은 0 */
  const homeRank = (key: string) => (fixedKeys.some((k) => k.key === key) ? -1 : (homeData?.list.findIndex((k) => k.key === key) ?? -1) + 1)
  const span = weekWindow(today)
  const spanText = `${Number(span.from.slice(5, 7))}/${Number(span.from.slice(8, 10))}~${Number(span.to.slice(5, 7))}/${Number(span.to.slice(8, 10))}`

  const refresh = () => {
    void yt.refresh()
    if (prefs.added.length) setExtraKey((k) => k + 1)
  }
  // D-222 거르던 채널을 [채널] 탭에서 꺼 두면 그 채널은 목록에서 빠진다 — 그대로 거르면 '영상이 없습니다' 만 보여 '전체 채널' 로 본다
  const liveChannel = channel && prepared?.channels.some((c) => c.id === channel) ? channel : ''
  const filter = useMemo(() => ({ type, channels: liveChannel ? [liveChannel] : [] }), [type, liveChannel])

  const csv = () => {
    if (!prepared) return
    const d = new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10).replace(/-/g, '')
    // 파일 이름은 영문(브라우저마다 한글 이름이 'download' 로 바뀌는 일이 있다) — 매출 · 비용 CSV 와 같은 꼴
    downloadText(`youtube-benchmark-${d}${yt.sample ? '-sample' : ''}.csv`, videosCsv(prepared.videos), 'text/csv')
  }
  const copy = useCallback((text: string, what = '제목') => void copyText(text).then((ok) => showToast(ok ? `${what}${particle(what, '을/를')} 복사했어요 — 올릴 곳(유튜브 · 인스타 · 블로그)의 글 칸을 길게 누르고 [붙여넣기] 하세요.` : '복사하지 못했습니다 — 길게 눌러 직접 복사해 주세요.')), [showToast])
  const openVideo = useCallback((v: YtVideo | RadarVideo) => setDetail(rvById.get(v.id) ?? null), [rvById])
  // 숫자 뒤 영상 목록(D-198)에서 영상을 누르면 같은 영상 상세 창
  const peekEnv = useMemo(() => ({ onOpenVideo: openVideo, noThumb: yt.sample }), [openVideo, yt.sample])

  const saveOpp = async (o: Opportunity) => {
    if (readOnly) return showToast('팀장 화면을 보는 중에는 저장하지 않습니다.')
    if (notebook.failed) return showToast('내 콘텐츠를 읽지 못했습니다 — 새로고침한 뒤 다시 눌러 주세요(같은 주제가 두 번 담기지 않게).')
    if (notebook.ideas.some((i) => i.key === o.key)) return showToast(`${q(o.topic, '은/는')} 이미 [내 콘텐츠] 에 있습니다.`)
    try {
      if (!(await notebook.save(ideaFromOpportunity(o)))) return showToast('담는 중입니다 — 잠시만 기다려 주세요.')
      showToast(`${q(o.topic, '을/를')} 아이디어로 담았습니다 — [내 콘텐츠] 에 있습니다.`)
    } catch {
      showToast('내 콘텐츠에 담지 못했습니다 — 잠시 뒤 다시 눌러 주세요.')
    }
  }
  /** [이번 주로 확정] — 수첩에 '제작 예정' 으로(이미 있으면 그 줄의 단계만 · D-195) */
  const confirmOpp = async (o: Opportunity) => {
    if (readOnly) return showToast('팀장 화면을 보는 중에는 저장하지 않습니다.')
    if (notebook.failed) return showToast('내 콘텐츠를 읽지 못했습니다 — 새로고침한 뒤 다시 눌러 주세요(같은 주제가 두 번 담기지 않게).')
    const c = confirmInput(o, notebook.ideas)
    if (!c.changed) return showToast(`${q(o.topic, '은/는')} 이미 '${IDEA_STATUS_LABEL[c.input.status ?? 'idea']}' 단계입니다.`)
    try {
      if (!(await notebook.save(c.input))) return showToast('담는 중입니다 — 잠시만 기다려 주세요.')
      showToast(`${q(o.topic, '을/를')} 이번 주 제작 예정으로 담았습니다 — [내 콘텐츠] 에서 촬영일 · 체크리스트를 적을 수 있습니다.`)
    } catch {
      showToast('담지 못했습니다 — 잠시 뒤 다시 눌러 주세요.')
    }
  }
  /** [관심 없음] — 정확히 이 후보만 다음 추천에서 뺀다(추천 기준 › 숨긴 주제에서 되살림) */
  const muteOpp = async (o: Opportunity) => {
    if (readOnly) return showToast('팀장 화면을 보는 중에는 바꾸지 않습니다.')
    if (prefsBlocked()) return
    const ok = await updatePrefs({ ...prefs, muted: [...prefs.muted.filter((k) => k !== o.key), o.key] })
    showToast(ok ? `${q(o.topic, '을/를')} 후보에서 뺐습니다 — 추천 기준 › 숨긴 주제에서 되살릴 수 있습니다.` : '숨기지 못했습니다.')
  }
  const unmute = async (key: string) => {
    if (readOnly) return showToast('팀장 화면을 보는 중에는 바꾸지 않습니다.')
    if (prefsBlocked()) return
    const ok = await updatePrefs({ ...prefs, muted: prefs.muted.filter((k) => k !== key) })
    if (!ok) showToast('되살리지 못했습니다.')
  }
  const goNotebook = () => {
    // D-357 방금 확정한 주제를 보러 가는 길 — 접힌 '유튜브 롱폼 진행판' 을 펼쳐 둔다
    openFold('mk.make.long')
    setParam({ view: 'make' })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const setStatus = async (i: ContentIdea, status: IdeaStatus) => {
    try {
      await notebook.patch(i.id, { status })
    } catch {
      showToast('단계를 바꾸지 못했습니다.')
    }
  }
  /** D-231 내 콘텐츠 — 메모 · 촬영일 · 게시일 · 체크 · 올린 주소 */
  const patchIdea = async (i: ContentIdea, fields: Partial<Pick<ContentIdea, 'memo' | 'shootDate' | 'publishDate' | 'checks' | 'link' | 'status'>>, what: string) => {
    if (fields.link !== undefined && fields.link && !/^https:\/\/\S{4,}$/.test(fields.link)) return showToast('올린 주소는 https:// 로 시작하는 주소만 적을 수 있습니다.')
    try {
      await notebook.patch(i.id, fields)
      if (what === '메모' || what === '올린 주소') showToast(`${what}${particle(what, '을/를')} 저장했습니다.`)
      // D-232 '이 영상인가요?' [맞아요] — 주소 · 게시 완료 · 게시일을 한 번에 잇는다
      if (what === '올린 영상') showToast(`${q(i.topic, '을/를')} 올린 영상과 이었습니다 — 평소 대비 숫자가 이 줄과 '우리 채널 성과' 에 보여요.`)
    } catch {
      showToast(`${what}${particle(what, '을/를')} 저장하지 못했습니다 — 적은 것은 화면에 그대로 있습니다.`)
    }
  }
  const addCustom = async (topic: string): Promise<boolean> => {
    if (readOnly) return (showToast('팀장 화면을 보는 중에는 저장하지 않습니다.'), false)
    if (notebook.failed) return (showToast('내 콘텐츠를 읽지 못했습니다 — 새로고침한 뒤 다시 눌러 주세요.'), false)
    if (notebook.ideas.some((i) => i.topic === topic.trim())) return (showToast(`${q(topic.trim(), '은/는')} 이미 담겨 있습니다.`), false)
    try {
      const saved = await notebook.save(customIdea(topic))
      if (!saved) return false
      showToast(`${q(saved.topic, '을/를')} 제작 예정으로 담았습니다.`)
      return true
    } catch {
      showToast('담지 못했습니다 — 잠시 뒤 다시 눌러 주세요.')
      return false
    }
  }
  const removeIdea = async (i: ContentIdea) => {
    try {
      await notebook.remove(i.id)
      showToast(`${q(i.topic, '을/를')} 내 콘텐츠에서 뺐습니다.`)
    } catch {
      showToast('빼지 못했습니다.')
    }
  }
  const savePrefs = async (next: RadarPrefs): Promise<boolean> => {
    if (readOnly) return (showToast('팀장 화면을 보는 중에는 바꾸지 않습니다.'), false)
    if (prefsBlocked()) return false
    const ok = await updatePrefs(next)
    if (!ok) showToast('설정을 저장하지 못했습니다.')
    return ok
  }

  /**
   * D-241 AI 기획 한 줄 → 내 콘텐츠 '제작 예정'. 레이더 후보(o#)에서 나온 기획이면 그 후보 줄에 합치고(두 줄 안 생김),
   * 내 콘텐츠 줄(i#)을 가리키면 그 줄에. 대표: "열어보기를 누르면 진짜 뭔가 열리던지 뭔가 기록이 되든지".
   */
  const putPlan = async (item: AssistItem, ctx: AssistCtx, quiet = false): Promise<ContentIdea | null> => {
    if (readOnly) return (showToast('팀장 화면을 보는 중에는 저장하지 않습니다.'), null)
    if (notebook.failed) return (showToast('내 콘텐츠를 읽지 못했습니다 — 새로고침한 뒤 다시 눌러 주세요(같은 주제가 두 번 담기지 않게).'), null)
    const key = ctx.idOf(item.ref)
    const kind = refKind(item.ref)
    const opp = kind === 'o' && key ? (oppByKey.get(key) ?? null) : null
    const { input, existed } = aiPlanInput(item, opp, notebook.ideas, todayLocalDate(), kind === 'i' ? key : undefined)
    const saved = await notebook.save(input)
    if (!saved) return (showToast('담는 중입니다 — 잠시만 기다려 주세요.'), null)
    if (!quiet) showToast(existed ? `'${saved.topic}' 줄에 AI 기획을 더했습니다 — 제목 후보 · 메모에 있습니다.` : `${q(saved.topic, '을/를')} 제작 예정으로 담았습니다.`)
    return saved
  }
  const planActions: AssistItemAction[] = [
    {
      id: 'take',
      label: '내 콘텐츠에 담기',
      doneLabel: '내 콘텐츠에 담음',
      primary: true,
      once: true,
      run: async (item, ctx): Promise<AssistActionResult> => {
        const saved = await putPlan(item, ctx)
        return saved ? { to: ideaHref(saved.id), label: '내 콘텐츠에서 보기' } : false
      },
    },
    {
      id: 'script',
      label: '이 기획으로 대본 끝까지',
      // 먼저 담아 두고(대본을 저장할 줄) — 같은 판에서 대본을 이어 쓴다. 고른 기획 · 후보의 찍기 키트를 자료 맨 앞에.
      run: async (item, ctx): Promise<AssistActionResult> => {
        const saved = await putPlan(item, ctx, true)
        const key = ctx.idOf(item.ref)
        const opp = refKind(item.ref) === 'o' && key ? oppByKey.get(key) : undefined
        const kit = opp ? shootKit(opp) : null
        ctx.follow('radar.script', {
          title: item.title.slice(0, 40),
          targetId: saved?.id,
          section: {
            name: '고른 기획(이 기획 하나로 대본을 끝까지)',
            rows: [
              {
                제목: item.title,
                형식: item.tag ?? '',
                기획: item.detail ?? '',
                구성: item.outline ?? [],
                첫15초: item.body ?? '',
                ...(opp && kit
                  ? { 후보주제: opp.topic, 왜지금: opp.summary, 근거: opp.facts.slice(0, 3), 잘된영상: opp.benchmarks.slice(0, 3).map((b) => b.title), 구성_규칙: kit.outline.map((st) => `${st.at} ${st.what}`), 쇼츠3컷_규칙: kit.shorts.map((st) => `${st.at} ${st.what}`) }
                  : {}),
                ...(saved ? { 내콘텐츠_메모: saved.memo, 내콘텐츠_첫문장: saved.hook } : {}),
              },
            ],
          },
        })
        return true
      },
    },
  ]
  /** D-241 대본 답 → 그 기획 줄의 대본 칸(단계 '대본 준비' · 체크 '대본 · 첫 문장') */
  const scriptActions: AssistResultAction[] = [
    {
      id: 'save-script',
      label: '이 대본을 내 콘텐츠에 저장',
      doneLabel: '내 콘텐츠에 저장됨',
      run: async (ans, ctx): Promise<AssistActionResult> => {
        if (readOnly) return (showToast('팀장 화면을 보는 중에는 저장하지 않습니다.'), false)
        if (notebook.failed) return (showToast('내 콘텐츠를 읽지 못했습니다 — 새로고침한 뒤 다시 눌러 주세요.'), false)
        const text = answerText(ans.structured, ans.raw).slice(0, SCRIPT_MAX)
        let idea = ctx.entry.follow?.targetId ? notebook.ideas.find((i) => i.id === ctx.entry.follow?.targetId) : undefined
        if (!idea) idea = (await notebook.save(customIdea(ctx.entry.follow?.title || ans.structured?.headline || 'AI 대본'))) ?? undefined
        if (!idea) return false
        const status: IdeaStatus = idea.status === 'idea' || idea.status === 'selected' ? 'script' : idea.status
        const checks: MakeCheckId[] = idea.checks.includes('script') ? idea.checks : [...idea.checks, 'script']
        const saved = await notebook.patch(idea.id, { script: text, status, checks })
        if (!saved) return false
        showToast(`'${saved.topic}' 줄에 대본을 저장했습니다 — 단계 '대본 준비'.`)
        return { to: ideaHref(saved.id), label: '내 콘텐츠에서 대본 보기' }
      },
    },
  ]
  /** D-251 묶음 전체를 내 콘텐츠 대본 칸에(이미 있는 줄이면 그 줄에 · 단계 '대본 준비') — 돌려주는 값은 그 줄 주소 */
  const savePack = async (p: ContentPack): Promise<string | null> => {
    if (readOnly) return (showToast('팀장 화면을 보는 중에는 저장하지 않습니다.'), null)
    if (notebook.failed) return (showToast('내 콘텐츠를 읽지 못했습니다 — 새로고침한 뒤 다시 눌러 주세요(같은 주제가 두 번 담기지 않게).'), null)
    const script = packText(p).slice(0, SCRIPT_MAX)
    const withScript = (c: MakeCheckId[]): MakeCheckId[] => (c.includes('script') ? c : [...c, 'script'])
    try {
      const existing = ideaOfPack(p.key, p.topic, p.source.custom)
      if (existing) {
        // 그 줄에 다른 대본(AI 대본 끝까지 · 손으로 고친 것)이 있으면 바꾸기 전에 묻는다
        if (existing.script.trim() && existing.script !== script && !window.confirm(`'${existing.topic}' 줄에 이미 대본이 있어요.\n이 묶음으로 바꿀까요? (지금 대본은 지워집니다 — 남기려면 [취소] 뒤 내 콘텐츠에서 먼저 복사해 두세요)`)) return null
        const status: IdeaStatus = existing.status === 'idea' || existing.status === 'selected' ? 'script' : existing.status
        const saved = await notebook.patch(existing.id, { script, status, checks: withScript(existing.checks) })
        if (!saved) return (showToast('저장하지 못했습니다 — 잠시 뒤 다시 눌러 주세요.'), null)
        showToast(`'${saved.topic}' 줄에 이 묶음을 대본으로 저장했습니다 — 단계 '대본 준비'.`)
        return ideaHref(saved.id)
      }
      const opp = oppByKey.get(p.key)
      const base = opp ? ideaFromOpportunity(opp) : { ...customIdea(p.topic), key: p.key }
      const saved = await notebook.save({ ...base, hook: p.source.hook, status: 'script', script, checks: ['script'] })
      if (!saved) return (showToast('담는 중입니다 — 잠시만 기다려 주세요.'), null)
      showToast(`${q(saved.topic, '을/를')} 내 콘텐츠에 담았습니다 — 대본 칸에 묶음 전체가 있습니다.`)
      return ideaHref(saved.id)
    } catch {
      showToast('담지 못했습니다 — 잠시 뒤 다시 눌러 주세요.')
      return null
    }
  }
  /** D-259 영상 창 [AI로 우리 회사 버전] → 내 콘텐츠(같은 영상은 같은 줄 · 다른 대본이 있으면 먼저 묻기 · 지난 단계는 그대로) */
  const saveAdapt = async (input: IdeaInput): Promise<string | null> => {
    if (readOnly) return (showToast('팀장 화면을 보는 중에는 저장하지 않습니다.'), null)
    if (notebook.failed) return (showToast('내 콘텐츠를 읽지 못했습니다 — 새로고침한 뒤 다시 눌러 주세요(같은 영상이 두 번 담기지 않게).'), null)
    try {
      const existing = notebook.ideas.find((i) => i.key === input.key)
      if (existing?.script.trim() && existing.script !== input.script && !window.confirm(`'${existing.topic}' 줄에 이미 대본이 있어요.\n이 우리 버전으로 바꿀까요? (지금 대본은 지워집니다)`)) return null
      const status: IdeaStatus = existing && !(existing.status === 'idea' || existing.status === 'selected') ? existing.status : 'script'
      const checks: MakeCheckId[] = existing ? (existing.checks.includes('script') ? existing.checks : [...existing.checks, 'script']) : ['script']
      const saved = await notebook.save({ ...input, status, checks })
      if (!saved) return (showToast('담는 중입니다 — 잠시만 기다려 주세요.'), null)
      showToast(`${q(saved.topic, '을/를')} 내 콘텐츠에 담았습니다 — 대본 칸에 우리 버전 전체가 있습니다.`)
      return ideaHref(saved.id)
    } catch {
      showToast('담지 못했습니다 — 잠시 뒤 다시 눌러 주세요.')
      return null
    }
  }
  /**
   * D-558 '이렇게 찍으세요' AI 추천 제목 → 대본 → 내 보관함(내 콘텐츠). 제목마다 한 줄(같은 제목은 같은 줄 — 다시 담으면 그 줄을 고친다).
   * 히스토리(origin): 언제 · 이번 주 몇 순위 키워드 · AI 제목 몇 개 중 몇 번째 어떤 형식 · 같이 나온 제목 · 첫 문장 · 썸네일 · 구성(토큰 써서 얻은 것 다시 쓰기).
   */
  const saveKitScript = async (o: Opportunity, kit: KitAi, sc: KitScript, rank: number): Promise<string | null> => {
    if (readOnly) return (showToast('팀장 화면을 보는 중에는 저장하지 않습니다.'), null)
    if (notebook.failed) return (showToast('내 콘텐츠를 읽지 못했습니다 — 새로고침한 뒤 다시 눌러 주세요(같은 제목이 두 번 담기지 않게).'), null)
    const key = `${o.key}~t${sc.titleIndex}`.slice(0, 120)
    const script = sc.text.slice(0, SCRIPT_MAX)
    try {
      const existing = notebook.ideas.find((i) => i.key === key)
      if (existing?.script.trim() && existing.script !== script && !window.confirm(`'${existing.topic}' 줄에 이미 대본이 있어요.\n새 대본으로 바꿀까요? (지금 대본은 지워집니다 — 남기려면 [취소] 뒤 내 콘텐츠에서 먼저 복사해 두세요)`)) return null
      const savedAt = new Date().toISOString()
      const origin = originOf({ o, kit, script: sc, rank, week: weekStart(todayLocalDate()), savedAt })
      const titles = [sc.title, ...kit.titles.map((t) => t.text).filter((t) => t !== sc.title)]
      const status: IdeaStatus = existing && !(existing.status === 'idea' || existing.status === 'selected') ? existing.status : 'script'
      const base: MakeCheckId[] = existing?.checks ?? []
      const checks: MakeCheckId[] = [...new Set<MakeCheckId>([...base, 'title', 'script'])]
      const saved = await notebook.save({
        ...ideaFromOpportunity(o),
        key,
        topic: sc.title,
        angle: kit.view || o.view,
        titleCandidates: titles,
        thumbnailCandidates: kit.thumbs.length ? [...kit.thumbs] : [...o.thumbs],
        hook: kit.hook,
        status,
        checks,
        script,
        // 사람이 고친 메모는 그대로 — 자동 메모(지난번 히스토리 한 줄)만 새로
        memo: existing?.memo.trim() && !(existing.origin && existing.memo === originMemo(existing.origin)) ? existing.memo : originMemo(origin),
        origin,
      })
      if (!saved) return (showToast('담는 중입니다 — 잠시만 기다려 주세요.'), null)
      showToast(`${q(saved.topic, '을/를')} 내 보관함(내 콘텐츠)에 담았습니다 — 대본 · 어디서 왔는지 · 같이 나온 제목까지 있습니다.`)
      return ideaHref(saved.id)
    } catch {
      showToast('담지 못했습니다 — 잠시 뒤 다시 눌러 주세요.')
      return null
    }
  }
  const saveBrief = async (next: ChannelBrief | null) => {
    const ok = await savePrefs({ ...prefs, brief: next })
    if (ok) showToast(next ? '채널 설계 기준을 저장했습니다 — 다음 AI 기획 · 대본부터 이 기준으로 씁니다.' : '채널 설계 기준을 기본값으로 되돌렸습니다.')
    return ok
  }

  const benchChannels = prepared ? prepared.channels.filter((c) => !c.mine).length : 0
  const aiAx = prepared ? prepared.channels.filter((c) => !c.mine && ['ai', 'ax'].includes(groupOf(c, prefs.overrides))).length : 0
  const recent30 = rvideos.filter((v) => !v.mine && v.ageDays <= 30).length

  const feedButtons = (
    <>
      <FeedButton onClick={refresh} disabled={loading} testId="yt-refresh" icon={<RefreshCw aria-hidden="true" className={`size-4 ${loading ? 'animate-spin' : ''}`} />}>
        지금 새로 가져오기
      </FeedButton>
      <FeedButton onClick={csv} disabled={!prepared} title="CSV 파일 — 엑셀에서 열려요" testId="yt-csv" icon={<Download aria-hidden="true" className="size-4" />}>
        엑셀로 받기
      </FeedButton>
    </>
  )
  // D-295 채널 설계 기준은 대표 계정만(접힌 채로) — 팀장 · 구독 고객은 설정 › 내 브랜드로 각자
  /** D-603 다른 판 안([자세히 보기] · 묶음 화면 판)에 들어갈 때 — 테두리 칸 없이 · D-630 유튜브를 못 받았을 때도 [더 보기] 안에 이 모양으로 */
  const briefInline = !readOnly && !isMarketingCustomer() ? <BriefCard plain brief={brief} custom={!!prefs.brief} readOnly={readOnly} onSave={saveBrief} /> : null
  const home = view === 'plan' && !packKey && !weekOn && !firstScreen
  // D-616 뜨는 주제 줄을 눌러 펼친 판 — 예전 '이번 주 찍을 것' 카드와 같은 단추 · 같은 저장(확정 · 담기 · 관심 없음 · AI 추천 대본)
  const oppCard: OppCard = {
    status: oppStatus,
    readOnly,
    noThumb: yt.sample,
    onConfirm: (o) => void confirmOpp(o),
    onSave: (o) => void saveOpp(o),
    onMute: (o) => void muteOpp(o),
    onCopy: (t, what) => copy(t, what),
    onOpenVideo: openVideo,
    brand: { brief, cores, ai: mkAi && !readOnly, onCore: chooseCore },
    onKeepScript: saveKitScript,
  }
  /** D-511 첫 화면 대화창 — 쓴 말(규칙)이 정한 곳으로. 1주일치는 열기만(AI 는 그 화면에서 두 번 눌러 확인) */
  const onAsk = (r: MkRoute) => {
    if (r.kind === 'week') openWeek(false)
    else if (r.kind === 'view') {
      navigate(`/marketing?view=${r.view}`)
      window.scrollTo({ top: 0 })
    } else if (r.kind === 'link') navigate(r.href)
    else if (r.kind === 'pack') openPack(`custom:${cleanTopic(r.topic)}`)
  }
  const homeStatus = prepared ? 'ready' : loading || yt.status === 'idle' ? 'loading' : 'none'
  // D-628 대화창은 오른쪽 판으로 — '대화창 같이' 를 고른 사람만 저절로 열린다
  const autoChat = useChatAutoOpen()
  const radarAssist =
    !readOnly && !firstScreen && !packKey && !weekOn && view !== 'plan' && (prepared || view === 'make') ? (
      <AiAssist
        variant="button"
        page="radar"
        scope={`radar:${view}`}
        title={`마케팅 · ${RADAR_VIEWS.find((v) => v.key === view)?.label ?? ''}`}
        presets={RADAR_ASSIST[view] ?? RADAR_ASSIST.plan}
        build={assistBuild}
        itemActions={(id) => (PLAN_ASSISTS.has(id) ? planActions : null)}
        resultActions={(id) => (id === 'radar.script' ? scriptActions : null)}
      />
    ) : null

  return (
    <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-5" data-testid="yt-page">
      <div className="flex flex-col gap-1">
        {/* D-233 대표 "왼쪽 위 콘텐츠 레이더라는 이름 말고 마케팅 · 브랜딩으로" — 이름은 하나, 어디인지는 아래 목차 탭이 말한다 */}
        <PageHeader
          title="마케팅 · 브랜딩"
          showOnPhone
          descriptionAsHint
          description={mkText('주제 하나를 누르면 제목 · 유튜브 대본 · 짧은 영상(릴스) 대본 · 블로그 글 · 카드뉴스 · 올릴 때 쓰는 글이 한 번에 나옵니다. 주제는 참고 채널(남의 인기 유튜브)의 최근 영상을 6시간마다 새로 받아, 여러 채널에서 함께 오르고 평소보다 잘된 것을 근거와 함께 고릅니다(규칙 계산). 근거 · 관련 영상 · 시장 신호는 [유튜브] 화면 맨 아래 [더 보기] › [자세히 보기] 에 있습니다.')}
          // D-251 첫 화면(이번 주 키워드)에서는 새로 가져오기 · CSV 를 [자세히 보기] 안으로 — 다른 탭 · 아직 못 받았을 때는 그대로 위에
          // D-507 내 콘텐츠(만든 것 모음)에는 유튜브 새로 가져오기 · CSV 가 필요 없다 — 헷갈리지 않게 숨김
          // 휴대폰에서는 맨 위 [지금 새로 가져오기] · [CSV] 를 접는다(6시간마다 저절로 새로 · 첫 화면 [자세히 보기] 안에 그대로) — 첫 화면 한 줄을 아낀다
          actions={
            firstScreen || (view === 'plan' && (prepared || packKey || weekOn)) ? undefined : (
              <>
                {/* MK-SIMPLE(D-553) 예전 큰 보라 띠(질문 단추 서너 개 · 직접 묻기 · 모델) → 머리 오른쪽 [AI 도우미] 하나 — 질문 단추는 누르면 열리는 판 안에 그대로 */}
                {radarAssist}
                {/* D-627 새로 가져오기 · 엑셀로 받기는 화면 일이 아니라 도구 — 경로 줄 오른쪽 [⋯] 안으로 */}
                {view !== 'make' && (
                  <InPageTools>
                    {feedButtons}
                    {/* D-630 받은 때 · 채널 · 영상 수 — 새로 가져오기 아래 작은 글 */}
                    {prepared && (
                      <p className="t-meta px-3 py-1.5 text-slate-600">
                        <FeedMeta prepared={prepared} fetchedAt={yt.feed?.fetchedAt ?? ''} failed={yt.feed?.failed ?? []} />
                      </p>
                    )}
                  </InPageTools>
                )}
              </>
            )
          }
        />
        {/* 보조 이름 · 받은 때 · 채널 수는 작은 글 한 줄(D-195 — '이번 주 찍을 것' 보다 먼저 눈을 끌지 않게) */}
        {/* MK-SIMPLE(D-553) '무엇을 하는 곳' 한 줄은 첫 화면 · 이번 주 찍을 것에만 — 다른 화면은 아래 '이 화면은' 한 줄이 그 화면을 말한다(같은 말 두 번 0) */}
        {/* D-630 받은 때 · 채널 수 · 영상 수는 화면 머리에 깔지 않는다 — 유튜브(이번 주 뜨는 주제)는 판 맨 아래 [더 보기] 안,
            남의 인기 영상(인기 영상 · 참고 채널 · 올리는 때)은 경로 줄 오른쪽 [⋯] 안(새로 가져오기 옆). 들어오면 이름 + 목록만 */}
        {!packKey && !weekOn && firstScreen && (
          // D-630 첫 화면의 '무엇을 하는 곳' 한 줄은 이 줄 하나(대화창 제목 아래 설명 줄은 ? 안으로) — 시험 이름 mk-first-about
          <p className="t-meta flex flex-wrap items-center gap-x-3 gap-y-0.5 text-slate-500" data-testid="mk-first-about">
            {/* D-507 이곳이 무엇을 해 주는지 한 줄(쉬운 말) — 예전 이름(콘텐츠 레이더)은 괄호로 남긴다 */}
            {/* D-627 한 줄은 첫 화면에만 · 짧게(30자 안) — 이번 주 찍을 것(유튜브)은 판 머리 '이번 주 무엇을 올릴까요?' + 1 → 2 → 3 이 말한다 */}
            {firstScreen && (
              <span
                className="font-semibold text-slate-700"
                data-testid="radar-subtitle"
                // D-573 대표가 아닌 계정에는 예전 이름을 보이지 않는다 — 대표는 마우스를 올리면 예전 이름(콘텐츠 레이더)
                title={customer ? undefined : '예전 이름: 콘텐츠 레이더 — 유튜브 참고 채널 분석'}
              >
                {customer ? '내 유튜브 · SNS 에 올릴 글 · 대본 만들기' : '우리 유튜브 · SNS · 블로그에 올릴 글 만들기'}
              </span>
            )}
          </p>
        )}
      </div>
      {prefsFailed && !readOnly && (
        <div role="alert" className="flex flex-wrap items-center gap-2 rounded-(--radius-control) border border-slate-200 bg-white px-3 py-2" data-testid="radar-prefs-failed">
          <p className="t-sub min-w-0 flex-1 break-keep text-warning-700">채널 · 추천 설정을 읽지 못했습니다. 저장해 둔 설정은 그대로 있고, 다시 읽기 전에는 바꾸지 않습니다.</p>
          <Button size="sm" variant="secondary" onClick={reloadPrefs} data-testid="radar-prefs-retry">
            <RefreshCw aria-hidden="true" className="size-4" /> 다시 읽기
          </Button>
        </div>
      )}

      {/* D-231 목차는 데이터를 받기 전에도 — 내 콘텐츠 · 홍보 글 · 홈페이지는 유튜브 데이터 없이도 쓴다. 묶음 화면에서는 [← 이번 주 키워드] 하나로 */}
      {!packKey && !weekOn && !firstScreen && (
        <div role="tablist" data-testid="yt-views">
          <MarketingTabs active={view} onRadar={(k) => setParam({ view: k })} />
        </div>
      )}
      {/* D-560 '남의 인기 영상' 한 칸 안 — 인기 영상 · 참고 채널 · 올리는 때 · 길이 */}
      {!packKey && !weekOn && !firstScreen && isLookView(view) && <LookTabs view={view} onPick={(k) => setParam({ view: k })} />}
      {/* D-507 화면마다 맨 위 '이 화면은' 한 줄(첫 화면은 키워드 칸 안의 1 → 2 → 3) */}
      {!packKey && !weekOn && view !== 'plan' && <ScreenGuide plain id={`radar.${view}`} what={RADAR_GUIDE[view].what} tip={RADAR_GUIDE[view].tip} steps={RADAR_GUIDE[view].steps} />}
      {/* D-239 마케팅 AI 도우미(탭마다 다른 질문) — MK-SIMPLE(D-553) 띠 대신 위 머리 오른쪽 [AI 도우미] 단추(radarAssist). 이번 주 찍을 것의 질문 판은 [자세히 보기] 안 그대로 */}

      {packKey ? (
        packSource ? (
          <PackView
            guide={<ScreenGuide plain id="radar.pack" what="고른 주제로 글 · 대본이 한 번에 나온 곳" tip={isMarketingCustomer() ? '고른 주제로 제목 · 대본 · 블로그 글이 한 번에 나온 곳이에요.' : '고른 주제로 제목 · 대본 · 블로그 글 · 카드뉴스가 한 번에 나온 곳이에요.'} steps={['위 칩으로 칸 고르기', '[이 칸 복사]', '올릴 곳에 붙여넣기']} />}
            source={packSource}
            brief={brief}
            rank={homeRank(packKey)}
            readOnly={readOnly}
            ownerAi={mkAi}
            savedIdeaHref={packIdea?.script ? ideaHref(packIdea.id) : null}
            onBack={closePack}
            onCopy={(t, what) => copy(t, what)}
            onSave={savePack}
            briefSlot={briefInline}
            whySlot={
              packOpp ? (
                <PeekProvider value={peekEnv}>
                  <div className="flex flex-col gap-2.5" data-testid="mk-pack-why-body">
                    <p className="t-sub break-keep text-slate-800">
                      <b>왜 지금</b> — {packOpp.summary}
                    </p>
                    {/* D-253: '미래AI랩 관점' 대신 — 찍을 때 말할 각도 */}
                    <p className="t-sub break-keep rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900">
                      <b>이렇게 말해요</b> — {packOpp.view}
                    </p>
                    {packOpp.facts.length > 0 && (
                      <ul className="flex flex-wrap gap-1.5" aria-label="핵심 근거" data-testid="mk-pack-facts">
                        {packOpp.facts.map((f, i) => (
                          <li key={f} className="t-sub min-w-0 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-semibold break-keep text-slate-700">
                            <Peek videos={packOpp.factHits[i] ?? []} title={packOpp.topic} basis={f} kind="fact">
                              {f}
                            </Peek>
                          </li>
                        ))}
                      </ul>
                    )}
                    {relatedVideos(packOpp).length > 0 && (
                      <>
                        <p className="t-sub font-semibold text-slate-800">
                          관련 영상 {relatedVideos(packOpp).length}편 — 평소보다 잘된 순 · 구조만 참고하고 제목 · 대사는 그대로 쓰지 않아요
                        </p>
                        <ul className="grid grid-cols-1 gap-x-3 lg:grid-cols-2" data-testid="mk-pack-videos">
                          {relatedVideos(packOpp).map((v) => (
                            <VideoRow key={v.id} v={v} onOpen={openVideo} noThumb={yt.sample} />
                          ))}
                        </ul>
                      </>
                    )}
                  </div>
                </PeekProvider>
              ) : packFixed ? (
                <div className="flex flex-col gap-2.5" data-testid="mk-pack-notices">
                  <p className="t-sub break-keep text-slate-800">
                    <b>왜 지금</b> — {packSource?.why}
                  </p>
                  <p className="t-sub font-semibold text-slate-800">이번 주 새로 올라온 공고 {packFixed.fresh.length}건 — 금액 · 자격은 공고 원문으로 확인해서 말해요</p>
                  <ul className="flex flex-col gap-1.5">
                    {[...packFixed.fresh.slice(0, 8), ...packFixed.closing.filter((n) => !packFixed.fresh.includes(n)).slice(0, 3)].map((n) => (
                      <li key={n.id} className="t-sub flex min-w-0 flex-wrap items-baseline gap-x-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
                        <span className="min-w-0 flex-1 font-semibold break-keep text-slate-900 [overflow-wrap:anywhere]">{n.title}</span>
                        <span className="t-meta shrink-0 text-slate-600">
                          {n.agency}
                          {n.applyEnd ? ` · 마감 ${Number(n.applyEnd.slice(5, 7))}/${Number(n.applyEnd.slice(8, 10))}` : ''}
                        </span>
                        {n.url && (
                          <a href={n.url} target="_blank" rel="noreferrer" className="t-meta inline-flex items-center gap-0.5 font-semibold text-red-700 underline underline-offset-2">
                            공고 <ExternalLink aria-hidden="true" className="size-3.5" />
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                  {/* D-560 그 주제 관련 영상 — 레이더가 분류한 최근 30일 영상(평소보다 잘된 순) */}
                  {(fixedVideos.get(packFixed.key)?.length ?? 0) > 0 ? (
                    <>
                      <p className="t-sub font-semibold text-slate-800">
                        관련 영상 {fixedVideos.get(packFixed.key)?.length}편{(fixedVideos.get(packFixed.key)?.length ?? 0) > 8 ? ' 가운데 잘된 8편' : ''} — 참고 채널 최근 30일 · 평소보다 잘된 순 · 구조만 참고하고 제목 · 대사는 그대로 쓰지 않아요
                      </p>
                      <ul className="grid grid-cols-1 gap-x-3 lg:grid-cols-2" data-testid="mk-pack-videos">
                        {(fixedVideos.get(packFixed.key) ?? []).slice(0, 8).map((v) => (
                          <VideoRow key={v.id} v={v} onOpen={openVideo} noThumb={yt.sample} />
                        ))}
                      </ul>
                    </>
                  ) : (
                    <p className="t-sub break-keep text-slate-600" data-testid="mk-pack-videos-none">
                      관련 영상 — 참고 채널 최근 30일에 이 주제로 분류된 영상이 아직 없어요{prepared ? '' : '(유튜브 자료를 받는 중이에요)'}.
                    </p>
                  )}
                </div>
              ) : null
            }
          />
        ) : (
          <div className="flex flex-col items-start gap-3 rounded-(--radius-panel) border border-slate-200 bg-white p-4" data-testid="mk-pack-missing">
            <p className="t-body break-keep text-slate-800">{!prepared && homeStatus === 'loading' ? '이번 주 키워드를 불러오는 중이에요…' : '이 키워드는 이번 주 목록에 없어요 — 새로 받은 데이터로 순위가 바뀌었을 수 있어요.'}</p>
            <Button variant="secondary" onClick={() => setParam({ pack: '', view: 'plan' })} data-testid="mk-pack-missing-back">
              주제 다시 고르기
            </Button>
          </div>
        )
      ) : weekOn ? (
        <WeekView
          setup={weekPlanSetup}
          topicRow={weekTopicRow}
          brief={brief}
          ws={readOnly ? undefined : workspaceId}
          start={weekStartParam || undefined}
          backLabel={weekFromMake ? '내 콘텐츠' : '주제 고르기'}
          readOnly={readOnly}
          ownerAi={mkAi}
          savedLongHref={(() => {
            const t0 = weekPlanSetup.pairs[0]?.source
            const idea = t0 ? ideaOfPack(t0.key, t0.topic, t0.custom) : undefined
            return idea?.script ? ideaHref(idea.id) : null
          })()}
          onBack={closeWeek}
          guide={<ScreenGuide plain id="radar.week" what="일주일치를 한 번에 만든 곳" tip="일주일 동안 올릴 것 — 유튜브 긴 영상 1편 · 짧은 영상 3편 · 스레드 글 7개를 한 번에 만든 곳이에요." steps={['아래 탭에서 고르기', '[복사] 하기', '올릴 날에 올리기']} />}
          onCopy={(t, what) => copy(t, what)}
          onSaveLong={savePack}
        />
      ) : view === 'make' ? (
        <MakeView
          focusId={params.get('idea') ?? ''}
          ideas={notebook.ideas}
          readOnly={readOnly}
          failed={notebook.failed}
          mine={mineVideos}
          feedReady={!!prepared}
          sample={yt.sample}
          onStatus={(i, s) => void setStatus(i, s)}
          onPatch={(i, f, what) => void patchIdea(i, f, what)}
          onRemove={(i) => void removeIdea(i)}
          onCopy={(t, what) => copy(t, what)}
          onAdd={addCustom}
          brief={briefInline}
          projects={
            <>
              <WeekProjects onOpen={openProject} onMake={() => openWeek(false)} />
              {/* D-355 1주일치 밖에서 하나씩 쓴 스레드 · 릴스 글까지 — 만든 것 전부 한 목록 */}
              <AllMade ideas={notebook.ideas} workspaceId={workspaceId} />
            </>
          }
        />
      ) : firstScreen ? (
        <>
          {/* D-511 첫 화면 — 대화창 하나 · 살펴보기 · 만들기 목록 · (D-637 맨 아래) 지난번 하던 것 접힌 한 줄. 키워드 판 · 자세히 보기 · 시장 신호는 [이번 주 찍을 것] 안 */}
          {/* D-564 대표가 아닌 계정이 처음 왔을 때 — 내 채널(이름 · 회사 · 분야 · 올릴 주제)부터. 적으면 다시 안 보인다 */}
          {!readOnly && customer && <MkStart workspaceId={workspaceId} picked={prefs.interests ?? []} prefsReady={prefsReady} onSaveInterests={(ids) => savePrefs({ ...prefs, interests: ids })} />}
          {/* D-566 처음 시작 길 — 지금 할 한 가지(다섯 걸음) → 다 하면 오늘의 한 가지(요일마다). 대표가 아닌 계정에만 */}
          {!readOnly && customer && <MkPath workspaceId={workspaceId} ideas={notebook.ideas} interests={(prefs.interests ?? []).length} prefsReady={prefsReady} />}
          {/* D-628 첫 화면 대화창(무엇을 만들까요?)은 오른쪽 판으로 — 가운데는 살펴보기 · 만들기 목록 · 지난번 하던 것(접힘). 처음은 [대화 시작] 카드 */}
          {readOnly ? null : (
            <PageChat scope="mk" auto={autoChat}>
              <ChatStartGate scope="mk" title="무엇을 만들까요?" sub="한 줄만 쓰면 글 · 대본을 만들어요">
                <MkAsk onRoute={onAsk} />
              </ChatStartGate>
            </PageChat>
          )}
          <div role="tablist" data-testid="yt-views">
            <MarketingTabs
              active={null}
              home
              onRadar={(k) => {
                navigate(`/marketing?view=${k}`)
                window.scrollTo({ top: 0 })
              }}
            />
          </div>
          {/* D-637 지난번 하던 것 — 목록 아래 접힌 한 줄(누르면 주제 · 다음 할 일 · [이어서 하기]) */}
          {!readOnly && resume && <ResumeCard {...resume} />}
        </>
      ) : home ? (
        <>
          {prepared && <FeedNotices sample={yt.sample} message={yt.status === 'ready' || yt.status === 'sample' ? '' : yt.message} extraMessage={extra.status === 'error' ? extra.message : ''} />}
          {/* D-628 이번 주 찍을 것(유튜브)의 AI 도우미 = 이 화면의 대화창 — 오른쪽 판에 뜬다([자세히 보기] 를 펴지 않아도 · [⋯] 에서도 열린다) */}
          {prepared && plan && focus && !readOnly && (
            <AiAssist
              page="radar"
              scope="radar:plan"
              title="마케팅 · 이번 주 찍을 것"
              presets={RADAR_ASSIST.plan}
              build={assistBuild}
              itemActions={(id) => (PLAN_ASSISTS.has(id) ? planActions : null)}
              resultActions={(id) => (id === 'radar.script' ? scriptActions : null)}
              dock="auto"
            />
          )}
          <PeekProvider value={peekEnv}>
          <KeywordHome
            // D-616 이번 주 뜨는 주제 = 예전 '이번 주 찍을 것' 1~10위(같은 후보) — 줄을 누르면 이유 · 근거 · 찍는 법 · 확정 · 만들기
            opps={plan ? { byKey: oppByKey, card: oppCard } : undefined}
            fixed={fixedHome}
            mine={myHome}
            keywords={homeKeys}
            status={homeStatus}
            aiDone={aiDone}
            fresh={change.fresh}
            basis={`이번 주 뜨는 주제: 참고 채널의 최근 2주 영상(6시간마다 새로) · 본업 주제 작은 글씨: 기업마당 이번 주(${spanText}) 새 공고(매일 아침 9시)`}
            change={change.line}
            onPick={openPack}
            onCustom={(t) => openPack(`custom:${t}`)}
            week={{ ai: mkAi && !readOnly && weekPlanSetup.pairs.length > 0, done: weekDone, wait: customer && !weekTopics.ready, onOpen: openWeek, topics: weekDone ? null : weekTopicRow }}
            resume={null}
            // D-630 받은 때 · 채널 · 영상 수는 [더 보기] 안 작은 글 · 못 받았을 때 안내(예시로 보기)는 목록 자리 바로 아래
            meta={prepared ? <FeedMeta prepared={prepared} fetchedAt={yt.feed?.fetchedAt ?? ''} failed={yt.feed?.failed ?? []} /> : undefined}
            below={!prepared ? <SetupCard plain status={yt.status} message={yt.message} onSample={yt.showSample} /> : undefined}
            interests={{ picked: prefs.interests ?? [], topics: interestIds, readOnly, onSave: (ids) => savePrefs({ ...prefs, interests: ids }) }}
            // D-251 대표 "키워드 1등이 뭐고 왜 그런 거고 관련 영상은 뭐고 이런 건 다 아래에 몰아서" — 예전 첫 화면 전부를 [자세히 보기] 한 곳에
            // D-603 따로 떨어진 판(panel) 대신 위 판 맨 아래 한 줄 — 접힘 · 펼침 기억은 그대로(mk-more)
            more={
              prepared && plan && focus ? (
                <Fold
                  id="mk-more"
                  // D-616 주제마다 이유 · 근거 · 찍는 법 · 확정은 위 목록(줄을 누르면) — 같은 1~10위를 여기서 한 번 더 보이지 않는다
                  // D-627 접힌 줄은 이름 하나(요약 글 없음) — 무엇이 들어 있는지는 ?(hint)
                  title="자세히 보기"
                  hint="주제마다 왜 지금 · 근거 영상 · 제목 · 표지 글 · 이번 주로 확정은 위 '이번 주 뜨는 주제' 에서 그 주제를 누르면 펼쳐져요. 여기에는 시장 신호 · 추천 기준(숨긴 주제) · 이번 주 제작 예정 · 새로 가져오기 · 엑셀로 받기 · 채널 설계 기준이 있어요."
                  testId="mk-more"
                  // D-630 [더 보기] 안에서도 들어올 때마다 접힌 채 — 한 번 누를 때마다 한 덩어리씩([모두 펼치기] 를 해 둔 사람만 처음부터 펼침)
                  keepClosed
                  forceOpen={foldAllOpen()}
                >
                  <div className="flex flex-wrap gap-2">{feedButtons}</div>
                  <PeekProvider value={peekEnv}>
                    <PlanView
                      plan={plan}
                      // 시장 신호는 경제 · 경영 · AI 주제만(D-197) — 분류표 밖 낱말은 '인기' 탭의 기타 급상승에서 본다
                      rising={rising.filter((r) => r.fit)}
                      breakouts={breakouts}
                      // D-564 대표가 아닌 계정이 AI 쪽 관심 분야를 고르지 않았으면 — 시장 신호에서 AI 영역 · AI 판을 뺀다
                      focus={marketOnly ? { ...focus, domains: focus.domains.filter((d) => d.domain !== 'ai'), aiKeywords: [], workflow: [], fresh: [] } : focus}
                      noAi={marketOnly}
                      basis={marketOnly ? `최근 30일 영상 ${fmt(recent30)}편 · 참고 채널 ${benchChannels}곳 — 점수가 아니라 근거로 고릅니다` : `최근 30일 영상 ${fmt(recent30)}편 · 참고 채널 ${benchChannels}곳(AI · AX ${aiAx}곳) — 점수가 아니라 근거로 고릅니다`}
                      ideas={notebook.ideas}
                      readOnly={readOnly}
                      noThumb={yt.sample}
                      onUnmute={(k) => void unmute(k)}
                      onOpenVideo={openVideo}
                      onMix={(mix) => void savePrefs({ ...prefs, mix })}
                      onGoChannels={() => setParam({ view: 'channels' })}
                      onGoNotebook={goNotebook}
                    />
                  </PeekProvider>
                  {briefInline}
                </Fold>
              ) : (
                // 데이터를 아직 못 받았어도 채널 설계 기준은 고칠 수 있게 — D-630 화면 아래 따로 두던 판을 [더 보기] 안으로
                (briefInline ?? undefined)
              )
            }
          />
          </PeekProvider>
        </>
      ) : !prepared ? (
        <SetupCard status={yt.status} message={yt.message} onSample={yt.showSample} />
      ) : (
        <PeekProvider value={peekEnv}>
          <FeedNotices sample={yt.sample} message={yt.status === 'ready' || yt.status === 'sample' ? '' : yt.message} extraMessage={extra.status === 'error' ? extra.message : ''} />

          {/* D-605 대표 "남의 인기 영상 화면도 박스 많아 — 똑같이 정리" — 인기 영상 · 참고 채널 · 올리는 때 · 길이 모두 큰 판 하나 안에(칸 사이는 가는 가로선) */}
          <div className="flex min-w-0 flex-col rounded-(--radius-panel) border border-slate-200 bg-white px-3 py-3 sm:px-4 sm:py-4" data-testid="look-box" data-view={view}>
          {view === 'top' && (
            // D-630 들어오면 많이 본 영상 세 편 + [n편 더 보기] 만 — 이번 주 주목 주제 · 거르기 · 기간 · 키워드 · 숫자 한 줄은 접힌 한 줄 [기간 · 주제 고르기] 안
            <TopView
              prepared={prepared}
              rv={rvById}
              period={period}
              kw={kw}
              topN={topN}
              filter={filter}
              sample={yt.sample}
              onPeriod={(p) => setParam({ p: p === 'week' ? '' : p, kw: '' })}
              onKeyword={(k) => setParam({ kw: k })}
              onOpen={openVideo}
              banner={<HotBanner prepared={prepared} onPick={(k) => setParam({ p: '', kw: k })} />}
              filters={<Filters prepared={prepared} period={period} type={type} channel={liveChannel} topN={topN} onType={setType} onChannel={setChannel} onTopN={setTopN} />}
            />
          )}
          {view === 'channels' && <ChannelManager channels={fullFeed?.channels ?? []} prefs={prefs} readOnly={readOnly} failed={yt.feed?.failed ?? []} onPrefs={savePrefs} notify={showToast} />}
          {view === 'analysis' && <AnalysisView prepared={prepared} rvideos={rvideos} rv={rvById} onCopy={(t) => copy(t)} />}
          </div>
        </PeekProvider>
      )}

      {/* D-241 AI 도우미가 기획 · 대본을 쓸 때 따르는 채널 설계 기준 — 내 콘텐츠 맨 아래(이번 주 찍을 것에서는 [자세히 보기] · 묶음 화면 안)
          D-604 내 콘텐츠에서는 큰 판 맨 아래 한 줄(MakeView brief) */}
      <VideoDetail v={detail} clusters={plan?.clusters ?? []} onClose={() => setDetail(null)} noThumb={yt.sample} study={{ brief, readOnly, sample: yt.sample, onSave: saveAdapt }} />
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 받기 전 · 받은 때                                                       */
/* ------------------------------------------------------------------ */

/** D-627 새로 가져오기 · 엑셀로 받기 — [⋯] 메뉴 안이면 메뉴 줄 모양, 아니면(자세히 보기 안) 예전 단추 */
function FeedButton({ onClick, disabled, title, testId, icon, children }: { onClick: () => void; disabled?: boolean; title?: string; testId: string; icon: ReactNode; children: ReactNode }) {
  const inMenu = useInPageTools()
  if (inMenu)
    return (
      <button type="button" onClick={onClick} disabled={disabled} title={title} className={`${MENU_ROW} disabled:opacity-50`} data-testid={testId}>
        {icon} {children}
      </button>
    )
  return (
    <Button variant="secondary" onClick={onClick} disabled={disabled} title={title} data-testid={testId}>
      {icon} {children}
    </Button>
  )
}

/** 구독 고객 화면 — 운영자가 고칠 일은 그렇다고만(설정 · 키 · 담당자 이야기 0) */
function customerMessage(status: string, message: string): string {
  if (isMarketingCustomer() && (status === 'no_key' || /담당자|키가|설정/.test(message))) return '이번 주 뜨는 주제를 지금은 받아 올 수 없어요. 운영 쪽에서 고쳐야 하는 일이에요 — 그동안 주제를 직접 적어도 글 · 대본은 그대로 만들어요.'
  return message || '유튜브 데이터를 아직 받지 못했습니다.'
}

/** plain(D-630) — 다른 판 안(이번 주 뜨는 주제 판)에 놓일 때 테두리 칸 없이(상자 안 상자 0) */
function SetupCard({ status, message, onSample, plain = false }: { status: string; message: string; onSample: () => void; plain?: boolean }) {
  if (status === 'loading' || status === 'idle')
    return (
      <p className={`t-body flex items-center gap-2 text-slate-600 ${plain ? 'py-2' : 'rounded-(--radius-panel) border border-slate-200 bg-white px-4 py-6'}`} data-testid="yt-loading">
        <RefreshCw aria-hidden="true" className="size-5 animate-spin text-brand-600" /> 유튜브에서 받아 오는 중… (처음에는 20초쯤 걸립니다)
      </p>
    )
  return (
    <section className={`flex flex-col gap-3 ${plain ? '' : 'rounded-(--radius-panel) border border-slate-200 bg-white p-4 sm:p-5'}`} data-testid="yt-setup" data-status={status}>
      <p className="t-body flex items-start gap-2 break-keep text-slate-800">
        <TriangleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-warning-600" />
        <span>{customerMessage(status, message)}</span>
      </p>
      {/* D-1074 구독 고객이 할 수 없는 설정 이야기(키 · 배포)는 그리지 않는다 */}
      {status === 'no_key' && !isMarketingCustomer() && (
        <>
          {/* D-236: 아래 3단계는 개발 말이라 — 누가 할 일인지 먼저 쉬운 말로 */}
          <p className="t-sub break-keep text-slate-700" data-testid="yt-key-who">
            아래는 사이트를 설정하는 담당자가 할 일이에요 — 이 화면을 그대로 보여 주세요. 그전에도 [예시로 보기] 로 둘러볼 수 있어요.
          </p>
          <ol className="t-sub flex list-decimal flex-col gap-1 pl-6 break-keep text-slate-600" data-testid="yt-key-steps">
            <li>Google Cloud 콘솔에서 'YouTube Data API v3' 를 켜고 API 키를 만듭니다(예전 대시보드에 쓰던 키도 됩니다).</li>
            <li>Vercel › 이 프로젝트 › Settings › Environment Variables 에 이름 YOUTUBE_API_KEY 로 넣습니다.</li>
            <li>다시 배포(Redeploy)하면 이 화면이 실제 참고 채널로 바뀝니다.</li>
          </ol>
        </>
      )}
      <div>
        <Button variant="primary" onClick={onSample} data-testid="yt-sample">
          <PlayCircle aria-hidden="true" className="size-4" /> 예시로 보기
        </Button>
      </div>
    </section>
  )
}

/** 받은 때 · 채널 · 영상 · 못 받은 채널 — 머리 아래 작은 글 */
function FeedMeta({ prepared, fetchedAt, failed }: { prepared: Prepared; fetchedAt: string; failed: string[] }) {
  const t = Date.parse(fetchedAt)
  const when = Number.isFinite(t) ? new Date(t + 9 * 3_600_000).toISOString().slice(5, 16).replace('-', '월 ').replace('T', '일 ') : ''
  return (
    <span className="flex flex-wrap gap-x-3 gap-y-0.5" data-testid="yt-feedline">
      {when && <span>받은 때 {when}</span>}
      <span>채널 {prepared.channels.length}곳</span>
      <span>영상 {fmt(prepared.videos.length)}편</span>
      {failed.length > 0 && <span className="text-warning-700" data-testid="yt-failed">못 받은 채널 {failed.join(' · ')}</span>}
    </span>
  )
}

/** 예시 데이터 띠 · 받기 문제 안내(있을 때만) */
function FeedNotices({ sample, message, extraMessage }: { sample: boolean; message: string; extraMessage: string }) {
  if (!sample && !message && !extraMessage) return null
  return (
    <div className="flex flex-col gap-2">
      {sample && (
        // D-627 한 줄로 — 언제 바뀌는지는 마우스를 올리면
        <p className="t-body rounded-(--radius-control) border border-slate-200 bg-white px-4 py-3 font-semibold break-keep text-danger-700" title="지어낸 채널 · 숫자예요 — 유튜브 연결 설정을 마치면 실제 참고 채널로 바뀝니다." data-testid="yt-sample-banner">
          예시 데이터예요.
        </p>
      )}
      {message && (
        <p className="t-sub rounded-(--radius-control) border border-slate-200 bg-white px-3 py-2 break-keep text-warning-800" data-testid="yt-message">
          {message}
        </p>
      )}
      {extraMessage && <p className="t-meta break-keep text-warning-700">{extraMessage}</p>}
    </div>
  )
}

/** 이번 주 주목 주제 TOP 3 — 거르기 없이 7일 안 전체에서. 누르면 그 키워드로 인기 영상 */
function HotBanner({ prepared, onPick }: { prepared: Prepared; onPick: (keyword: string) => void }) {
  // D-197 — '반드시 · 완전히' 같은 흔한 말은 주제가 아니다(같은 계산 · 걸러내기만)
  const topics = useMemo(() => extractTopics(periodVideos(prepared.videos, 'week'), prepared.channelWords, 8).filter((t) => !isNoiseKeyword(t.keyword)).slice(0, 3), [prepared])
  if (topics.length === 0) return null
  return (
    <section className="flex flex-col gap-2" data-testid="yt-hot">
      <HintTip tip={hintFor('이번 주 주목 주제 TOP 3')} label="이번 주 주목 주제 TOP 3">
        <h2 className="t-card flex items-center gap-2 font-bold text-slate-900">
          <IconChip icon={Flame} tone="red" /> 이번 주 주목 주제 TOP 3
        </h2>
      </HintTip>
      <ol className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {topics.map((t, i) => (
          <li key={t.keyword} className="min-w-0">
            {/* D-605 테두리 칸 → 테두리 없는 줄(누르면 그 주제 영상만 — 예전 그대로) */}
            <button type="button" onClick={() => onPick(t.keyword)} data-testid="yt-hot-item" className="tap flex min-h-12 w-full min-w-0 items-center gap-2.5 rounded-lg px-1.5 py-2 text-left hover:bg-slate-50">
              <span className="t-meta flex size-7 shrink-0 items-center justify-center rounded-full bg-slate-900 font-bold text-white">{i + 1}</span>
              <span className="flex min-w-0 flex-col">
                <span className="t-body font-bold break-keep text-slate-900 [overflow-wrap:anywhere]">{t.keyword}</span>
                <span className="t-meta text-slate-600">
                  {t.channels}채널 · 최고 {shortNum(t.topViews)}회
                </span>
              </span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* 인기 · 급상승                                                          */
/* ------------------------------------------------------------------ */

/** 거르기 — 필요할 때만 펼친다(D-194: 첫 화면에 필터 · 칩 · 숫자 · 카드가 한꺼번에 다투지 않게) */
function Filters({
  prepared,
  period,
  type,
  channel,
  topN,
  onType,
  onChannel,
  onTopN,
}: {
  prepared: Prepared
  period: YtPeriod
  type: YtType
  channel: string
  topN: number
  onType: (t: YtType) => void
  onChannel: (c: string) => void
  onTopN: (n: number) => void
}) {
  const [open, setOpen] = useState(false)
  const chName = prepared.channels.find((c) => c.id === channel)?.title
  const summary = [type === 'long' ? '긴 영상' : type === 'short' ? '쇼츠' : '전체', chName ?? '전체 채널', `TOP ${topN}`].join(' · ')
  const active = (type !== 'all' ? 1 : 0) + (channel ? 1 : 0)
  return (
    <div className="flex flex-col gap-2">
      <div>
        <button type="button" onClick={() => setOpen((x) => !x)} aria-expanded={open} className="tap t-sub inline-flex max-w-full items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:border-brand-400" data-testid="yt-filter-toggle">
          <SlidersHorizontal aria-hidden="true" className="size-4 shrink-0" />
          <span className="min-w-0 truncate">거르기 · {summary}</span>
          {active > 0 && <Badge tone="brand">{active}</Badge>}
          <ChevronDown aria-hidden="true" className={`size-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>
      {open && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2" data-testid="yt-filters">
          {period !== 'shorts' && (
            <div role="group" aria-label="영상 종류" className="flex rounded-(--radius-control) border border-slate-200 bg-slate-50 p-0.5">
              {(
                [
                  ['all', '전체'],
                  ['long', '긴 영상'],
                  ['short', '쇼츠'],
                ] as Array<[YtType, string]>
              ).map(([k, l]) => (
                <button key={k} type="button" aria-pressed={type === k} onClick={() => onType(k)} className={seg(type === k)} data-testid={`yt-type-${k}`}>
                  {l}
                </button>
              ))}
            </div>
          )}
          <label className="flex min-w-0 items-center gap-2">
            <span className="t-sub shrink-0 text-slate-600">채널</span>
            <select value={channel} onChange={(e) => onChannel(e.target.value)} data-testid="yt-channel" className="tap t-sub max-w-[14rem] min-w-0 rounded-(--radius-control) border border-slate-300 bg-white px-2 py-2 text-slate-800">
              <option value="">전체 채널</option>
              {prepared.channels.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                  {c.mine ? ' (내 채널)' : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2">
            <span className="t-sub shrink-0 text-slate-600">보기</span>
            <select value={topN} onChange={(e) => onTopN(Number(e.target.value))} data-testid="yt-topn" className="tap t-sub rounded-(--radius-control) border border-slate-300 bg-white px-2 py-2 text-slate-800">
              {TOP_NS.map((n) => (
                <option key={n} value={n}>
                  TOP {n}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
    </div>
  )
}

function TopView({
  prepared,
  rv,
  period,
  kw,
  topN,
  filter,
  sample,
  onPeriod,
  onKeyword,
  onOpen,
  banner,
  filters,
}: {
  prepared: Prepared
  rv: ReadonlyMap<string, RadarVideo>
  period: YtPeriod
  kw: string
  topN: number
  filter: { type: YtType; channels: string[] }
  sample: boolean
  onPeriod: (p: YtPeriod) => void
  onKeyword: (k: string) => void
  onOpen: (v: YtVideo) => void
  /** D-630 접힌 한 줄 [기간 · 주제 고르기] 안 맨 위 — 이번 주 주목 주제 TOP 3 */
  banner?: ReactNode
  /** D-630 같은 접힌 줄 안 — 거르기(종류 · 채널 · TOP n) */
  filters?: ReactNode
}) {
  const [allKw, setAllKw] = useState(false)
  const counts = useMemo(() => Object.fromEntries(PERIODS.map((p) => [p, periodVideos(prepared.videos, p, filter).length])) as Record<YtPeriod, number>, [prepared, filter])
  const pool = useMemo(() => periodVideos(prepared.videos, period, filter), [prepared, period, filter])
  // D-197 — 경제 · 경영 · AI 핵심 키워드와 기타 급상승을 나눈다(같은 낱말 계산 · 나누기만)
  const allKeywords = useMemo(() => extractKeywords(pool, prepared.channelWords).filter((k) => !isNoiseKeyword(k.word)), [pool, prepared])
  const keywords = useMemo(() => allKeywords.filter((k) => isCoreKeyword(k.word)), [allKeywords])
  const otherKeywords = useMemo(() => allKeywords.filter((k) => !isCoreKeyword(k.word)).slice(0, 8), [allKeywords])
  const board = useMemo(() => boardOf(pool, topN, kw), [pool, topN, kw])
  const top = board.rows[0]
  const second = board.rows[1]
  const shownKw = allKw ? keywords : keywords.slice(0, 8)
  // D-507 60대+ — 휴대폰은 처음 10편만(한 줄 목록이라 30편이면 아홉 화면) · [나머지 n편 더 보기] · 기간 · 키워드 · TOP 을 바꾸면 다시 10편부터. PC 는 그대로
  // D-630 대표 "들어갔을 때 딱 한 가지만" — PC · 휴대폰 모두 처음 세 편만(1 · 2 · 3위) · [나머지 n편 더 보기]. [모두 펼치기] 를 해 둔 사람은 처음부터 전부
  const listKey = `${period}|${kw}|${topN}|${filter.type}|${filter.channels.join(',')}`
  const [moreKey, setMoreKey] = useState('')
  const [openAll] = useState(() => foldAllOpen())
  const cut = !openAll && moreKey !== listKey && board.rows.length > TOP_FIRST
  const rows = cut ? board.rows.slice(0, TOP_FIRST) : board.rows
  // 기간 · 키워드 · 거르기를 고른 채로 들어왔으면(주소 ?p= · ?kw=) 무엇으로 거른 목록인지 보이게 그 줄을 펼친 채로
  const picked = period !== 'week' || !!kw || filter.type !== 'all' || filter.channels.length > 0
  return (
    <div className="flex flex-col gap-3" data-testid="yt-top">
      <Fold
        id="yt.top.more"
        title="기간 · 주제 고르기"
        hint="이번 주 주목 주제 TOP 3 · 거르기(긴 영상 · 쇼츠 · 채널 · TOP 몇 편) · 기간(이번 주 · 이번 달 · 올해 · 쇼츠) · 인기 핵심 키워드 · 조회수 1위 · 평균 조회수가 여기 있어요. 고르면 아래 목록이 바뀌어요."
        keepClosed
        forceOpen={openAll || picked}
        className="border-b border-slate-100 data-[open=1]:pb-3"
        testId="yt-top-tools"
      >
      {banner}
      {filters}
      <div className="flex flex-wrap gap-2" role="group" aria-label="기간" data-testid="yt-periods">
        {PERIODS.map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={period === p}
            onClick={() => onPeriod(p)}
            title={PERIOD_HINT[p]}
            data-testid={`yt-period-${p}`}
            className={`tap t-sub inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 font-semibold ${period === p ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-brand-400'}`}
          >
            {PERIOD_LABEL[p]} TOP <span className={period === p ? 'text-white/80' : 'text-slate-400'}>{counts[p]}</span>
          </button>
        ))}
      </div>

      {allKeywords.length > 0 && (
        <section className="flex flex-col gap-2" data-testid="yt-keywords">
          <HintTip tip={hintFor('인기 핵심 키워드')} label="인기 핵심 키워드">
            <h2 className="t-card flex items-center gap-2 font-bold text-slate-900">
              <IconChip icon={Hash} tone="sky" /> 인기 핵심 키워드
            </h2>
          </HintTip>
          <p className="t-meta text-slate-500">경제 · 경영 · AI 주제</p>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" aria-pressed={!kw} onClick={() => onKeyword('')} className={`tap t-sub rounded-full border px-3 py-1 font-medium ${!kw ? 'border-slate-800 bg-slate-800 text-white' : 'border-slate-300 bg-white text-slate-600'}`}>
              전체
            </button>
            {shownKw.map((k, i) => (
              <button
                key={k.word}
                type="button"
                aria-pressed={kw === k.word}
                onClick={() => onKeyword(kw === k.word ? '' : k.word)}
                data-testid="yt-keyword"
                className={`tap t-sub rounded-full border px-3 py-1 font-medium break-keep ${kw === k.word ? 'border-brand-600 bg-brand-50 text-brand-800 ring-1 ring-brand-200' : i < 3 ? 'border-slate-400 bg-white font-semibold text-slate-900' : 'border-slate-300 bg-white text-slate-700'}`}
              >
                #{k.word} <span className="opacity-60">{k.videos}</span>
              </button>
            ))}
            {keywords.length > 8 && !allKw && (
              <button type="button" onClick={() => setAllKw(true)} className="tap t-sub rounded-full border border-dashed border-slate-300 px-3 py-1 font-medium text-slate-500" data-testid="yt-keyword-more">
                +{keywords.length - 8} 더 보기
              </button>
            )}
          </div>
          {otherKeywords.length > 0 && (
            <div className="flex flex-col gap-1.5 border-t border-slate-100 pt-2" data-testid="yt-keywords-other">
              <p className="t-meta text-slate-500">기타 급상승 — 경제 · 경영 · AI 밖(참고)</p>
              <div className="flex flex-wrap gap-1.5">
                {otherKeywords.map((k) => (
                  <button
                    key={k.word}
                    type="button"
                    aria-pressed={kw === k.word}
                    onClick={() => onKeyword(kw === k.word ? '' : k.word)}
                    data-testid="yt-keyword-other"
                    className={`tap t-sub rounded-full border px-3 py-1 font-medium break-keep ${kw === k.word ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-200 bg-slate-50 text-slate-600'}`}
                  >
                    #{k.word} <span className="opacity-60">{k.videos}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
      {board.rows.length > 0 && (
        // D-605 숫자 칸 셋(테두리 칸) → 가는 선 사이 한 줄 숫자(같은 숫자 · 같은 말) · D-630 접힌 줄 안으로
        <dl className="flex flex-wrap gap-x-6 gap-y-1.5 border-t border-slate-100 pt-2.5" data-testid="yt-summary">
          <SumStat label="조회수 1위" value={`${shortNum(top.views)}회`} hint={top.channelName} />
          <SumStat label="평균 조회수" value={`${shortNum(board.shownAvg)}회`} hint={`영상 ${board.rows.length}편`} />
          {board.myBestRank > 0 ? (
            <SumStat label="내 채널 최고 순위" value={`${board.myBestRank}위`} warn hint={`${shortNum(board.rows[board.myBestRank - 1].views)}회`} />
          ) : (
            <SumStat label="조회수 2위" value={second ? `${shortNum(second.views)}회` : '—'} hint={second?.channelName} />
          )}
        </dl>
      )}
      </Fold>

      {board.rows.length === 0 ? (
        <p className="t-body py-2 text-slate-500" data-testid="yt-empty">
          {kw ? `${q(kw, '이/가')} 든 영상이 없습니다.` : '이 기간에 올린 영상이 없습니다.'}
        </p>
      ) : (
        <>
          {/* D-630 접힌 채(세 편)는 세 칸으로 한 줄을 채운다 — 펼치면 예전 칸 수(4 · 5칸) */}
          <ol className={`grid grid-cols-1 gap-2.5 ${cut ? 'sm:grid-cols-3' : 'sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5'}`} data-testid="yt-grid" data-cut={cut ? '1' : '0'}>
            {rows.map((v, i) => (
              <VideoCard key={v.id} v={v} r={rv.get(v.id)} rank={i + 1} rising={isRising(v, board.periodAvg)} noThumb={sample} onOpen={onOpen} />
            ))}
          </ol>
          {cut && (
            <button type="button" onClick={() => setMoreKey(listKey)} className="tap t-body flex min-h-12 w-full items-center justify-center gap-1.5 rounded-(--radius-control) border border-slate-300 bg-white px-4 font-semibold text-slate-800 hover:border-brand-400" data-testid="yt-top-more">
              {board.rows.length - TOP_FIRST}편 더 보기 <ChevronDown aria-hidden="true" className="size-5" />
            </button>
          )}
        </>
      )}
    </div>
  )
}

/** D-605 인기 영상 위 숫자 한 줄의 한 칸 — 이름 · 숫자 · (보조) */
function SumStat({ label, value, hint, warn = false }: { label: string; value: string; hint?: string; warn?: boolean }) {
  return (
    <div className="flex min-w-0 flex-wrap items-baseline gap-x-1.5">
      <dt className="t-sub text-slate-600">{label}</dt>
      <dd className={`t-body font-extrabold tabular-nums ${warn ? 'text-warning-700' : 'text-slate-900'}`}>{value}</dd>
      {hint && <dd className="t-meta min-w-0 break-keep text-slate-500">{hint}</dd>}
    </div>
  )
}

function VideoCard({ v, r, rank, rising, noThumb, onOpen }: { v: YtVideo; r: RadarVideo | undefined; rank: number; rising: boolean; noThumb: boolean; onOpen: (v: YtVideo) => void }) {
  const [broken, setBroken] = useState(false)
  const medal = rank === 1 ? 'bg-amber-400 text-amber-950' : rank === 2 ? 'bg-slate-300 text-slate-900' : rank === 3 ? 'bg-orange-300 text-orange-950' : 'bg-slate-900/80 text-white'
  return (
    // D-605 카드 테두리 → 테두리 없이(그림 + 글 · 휴대폰은 가는 선으로 나눈 줄) — '내 채널' 은 그림 위 노란 칩 그대로
    <li className="flex min-w-0 flex-row gap-2.5 max-sm:border-b max-sm:border-slate-100 max-sm:pb-2.5 sm:flex-col sm:gap-1" data-testid="yt-card" data-mine={v.mine ? '1' : '0'} data-rising={rising ? '1' : '0'} data-tier={r?.tier ?? 'unknown'}>
      {/* 휴대폰은 한 줄 목록(썸네일 왼쪽) — PC 카드 여러 칸을 작게 줄이지 않는다(D-194) */}
      <button type="button" onClick={() => onOpen(v)} className="relative block aspect-video w-36 shrink-0 self-start overflow-hidden rounded-lg bg-slate-100 sm:w-full" aria-label={`${v.title} — 자세히 보기`} data-testid="yt-card-thumb">
        {noThumb || broken ? (
          <span className="flex size-full items-center justify-center text-slate-300">
            <PlayCircle aria-hidden="true" className="size-10" />
          </span>
        ) : (
          <img src={v.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} className="size-full object-cover" />
        )}
        <span className={`t-meta absolute top-1.5 left-1.5 rounded-full px-2 py-0.5 font-bold ${medal}`}>{rank}위</span>
        <span className="absolute top-1.5 right-1.5 flex flex-col items-end gap-1">
          {v.mine && (
            <span className="t-meta inline-flex items-center gap-0.5 rounded-full bg-amber-400 px-1.5 py-0.5 font-bold text-amber-950">
              <UserRound aria-hidden="true" className="size-3" /> 내 채널
            </span>
          )}
          {rising && (
            <span className="t-meta inline-flex items-center gap-0.5 rounded-full bg-red-600 px-1.5 py-0.5 font-bold text-white" data-testid="yt-rising">
              <Rocket aria-hidden="true" className="size-3" /> 급상승
            </span>
          )}
        </span>
        {/* D-630 긴 영상 · 쇼츠 표시는 그림(화면 읽기에는 글) — 글자는 누르면 뜨는 창에 */}
        <span className="absolute right-1.5 bottom-1.5 inline-flex items-center rounded bg-slate-900/80 p-1 text-white" title={v.isShort ? '쇼츠' : '긴 영상'}>
          {v.isShort ? <Smartphone aria-hidden="true" className="size-3.5" /> : <MonitorPlay aria-hidden="true" className="size-3.5" />}
          <span className="sr-only">{v.isShort ? '쇼츠' : '긴 영상'}</span>
        </span>
      </button>
      {/* D-630 카드 한 장 = 제목 + 조회수 — 채널 · 평소 대비 · 좋아요 · 댓글 · 올린 날 · 유튜브에서 보기는 누르면 뜨는 '참고 영상' 창에(지운 것 없음)
          화면 읽기 · 마우스(title)에는 채널 · 평소 대비 · 올린 날이 그대로 */}
      <div className="flex min-w-0 flex-1 flex-col gap-1 sm:px-0.5 sm:pb-2" title={`${v.channelName} · ${dateKo(v.publishedAt)} · 좋아요 ${v.likeRate.toFixed(1)}% · 댓글 ${shortNum(v.comments)}`}>
        {/* D-507 휴대폰에서 제목도 손가락 하나(44px) — 25px 줄을 정확히 누르기 어려웠다 */}
        <button type="button" onClick={() => onOpen(v)} className="tap t-sub line-clamp-2 text-left font-semibold break-keep text-slate-900 [overflow-wrap:anywhere] hover:text-brand-700 hover:underline">
          {v.title}
        </button>
        <p className="t-meta mt-auto flex flex-wrap items-center gap-x-2 gap-y-0.5 text-slate-600">
          <span className="inline-flex items-center gap-0.5 font-semibold text-slate-800">
            <Eye aria-hidden="true" className="size-3.5" /> {shortNum(v.views)}
          </span>
          <span className="sr-only" data-testid="yt-card-more">
            {v.channelName} · {r && r.ratio !== null ? `${ratioLine(r)} · ` : ''}좋아요 {v.likeRate.toFixed(1)}% · 댓글 {shortNum(v.comments)} · {dateKo(v.publishedAt)}
          </span>
        </p>
      </div>
    </li>
  )
}

/* ------------------------------------------------------------------ */
/* 분석                                                                  */
/* ------------------------------------------------------------------ */

function AnalysisView({ prepared, rvideos, rv, onCopy }: { prepared: Prepared; rvideos: RadarVideo[]; rv: ReadonlyMap<string, RadarVideo>; onCopy: (t: string) => void }) {
  const cmp = useMemo(() => compareMine(prepared), [prepared])
  const wd = useMemo(() => byWeekday(prepared.videos), [prepared])
  const hr = useMemo(() => byHour(prepared.videos), [prepared])
  const ln = useMemo(() => byLength(prepared.videos), [prepared])
  const fm = useMemo(() => formatByChannel(prepared.videos), [prepared])
  const cad = useMemo(() => uploadCadence(prepared.videos), [prepared])
  const mine = useMemo(() => myChannelStats(rvideos), [rvideos])
  const pats = useMemo(() => hotPatterns(rvideos), [rvideos])
  const week = useMemo(() => extractTopics(periodVideos(prepared.videos, 'week'), prepared.channelWords), [prepared])
  const month = useMemo(() => extractTopics(periodVideos(prepared.videos, 'month'), prepared.channelWords), [prepared])
  const best = (g: GroupStat | null) => (g ? `1위 ${g.label} · 평균 ${shortNum(g.avg)}회` : undefined)
  // D-507 표보다 결론 먼저 — 60대도 한 줄만 읽고 '언제 · 얼마나 길게' 를 정하게
  const answer = analysisAnswer(wd, hr, ln)
  return (
    // D-605 판 아홉 개 → 한 판 안 줄(한 줄 결론 → 접힌 칸들, 사이는 가는 가로선)
    <div className="flex flex-col [&>*+*]:border-t [&>*+*]:border-slate-100 [&>*]:py-1.5 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0" data-testid="yt-analysis">
      {answer && (
        <section className="flex flex-col gap-1 pb-3" data-testid="yt-analysis-answer" aria-label="한 줄로">
          <p className="t-meta font-semibold text-slate-600">한 줄로 — 참고 채널에서 요즘 잘된 때 · 길이</p>
          <p className="t-body font-bold break-keep text-slate-900">{answer}</p>
          <p className="t-sub break-keep text-slate-700">우리 영상도 이때 · 이 길이로 올려 보세요. 자세한 숫자는 아래 칸을 누르면 보여요.</p>
        </section>
      )}
      <MyChannelCard s={mine} />
      {cmp.length > 0 && (
        <Fold id="yt.compare" title="내 채널 vs 참고 채널 평균" defaultOpen testId="yt-compare">
          <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-4 gap-y-1.5">
            <span className="t-meta text-slate-400" />
            <span className="t-meta text-right font-semibold text-amber-700">내 채널</span>
            <span className="t-meta text-right font-semibold text-slate-500">참고 채널 평균</span>
            {cmp.map((r) => (
              <Row3 key={r.label} a={r.label} b={r.mine} c={r.bench} />
            ))}
          </div>
        </Fold>
      )}
      <HotPatternsCard stats={pats} />
      <Fold id="yt.weekday" title="잘 되는 요일" summary={best(bestOf(wd))} testId="yt-weekday">
        <StatList stats={wd} />
      </Fold>
      <Fold id="yt.hour" title="잘 되는 시간대" summary={best(bestOf(hr))} testId="yt-hour">
        {hr.length ? <StatList stats={hr} /> : <p className="t-sub text-slate-500">같은 시간대에 올린 영상이 2편 넘는 곳이 아직 없습니다.</p>}
      </Fold>
      <Fold id="yt.length" title="영상 길이별" summary={best(bestOf(ln))} testId="yt-length">
        <StatList stats={ln} />
      </Fold>
      <Fold id="yt.format" title="긴 영상 vs 쇼츠" testId="yt-format">
        <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-4 gap-y-1.5">
          <span className="t-meta text-slate-400">채널</span>
          <span className="t-meta text-right font-semibold text-slate-500">긴 영상 평균(편)</span>
          <span className="t-meta text-right font-semibold text-slate-500">쇼츠 평균(편)</span>
          {fm.map((r) => (
            <Row3 key={r.channel} a={r.channel} b={`${shortNum(r.longAvg)} (${r.longCount})`} c={`${shortNum(r.shortAvg)} (${r.shortCount})`} />
          ))}
        </div>
      </Fold>
      <Fold id="yt.cadence" title="채널별 업로드 주기" testId="yt-cadence">
        <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-4 gap-y-1.5">
          <span className="t-meta text-slate-400">채널</span>
          <span className="t-meta text-right font-semibold text-slate-500">평균 간격</span>
          <span className="t-meta text-right font-semibold text-slate-500">7일 · 30일</span>
          {cad.map((r) => (
            <Row3 key={r.channel} a={r.channel} b={r.avgDays === null ? '데이터 부족' : `${r.avgDays.toFixed(1)}일`} c={`${r.recent7} · ${r.recent30}편`} />
          ))}
        </div>
      </Fold>
      <Fold id="yt.ideas" title="단어로 본 주목 주제" summary={week[0] ? `이번 주 1위 ${week[0].keyword}` : undefined} count={week.length + month.length} testId="yt-ideas">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <p className="t-sub font-bold text-slate-900">이번 주</p>
            <TopicGrid topics={week} rv={rv} basis="이번 주" onCopy={onCopy} />
          </div>
          <div className="flex flex-col gap-2">
            <p className="t-sub font-bold text-slate-900">이번 달</p>
            <TopicGrid topics={month} rv={rv} basis="이번 달" onCopy={onCopy} />
          </div>
        </div>
      </Fold>
    </div>
  )
}

function TopicGrid({ topics, rv, basis, onCopy }: { topics: Topic[]; rv: ReadonlyMap<string, RadarVideo>; basis: string; onCopy: (t: string) => void }) {
  if (topics.length === 0) return <p className="t-sub py-1 text-slate-500">이 기간에 2개 이상 채널이 같이 다룬 주제가 없습니다.</p>
  return (
    // D-605 테두리 카드 → 가는 선으로 나눈 줄
    <ol className="grid grid-cols-1 lg:grid-cols-2 lg:gap-x-6">
      {topics.map((t, i) => (
        <li key={t.keyword} className="flex min-w-0 flex-col gap-2 border-t border-slate-100 py-3" data-testid="yt-topic">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="danger">{i + 1}위 주목 주제</Badge>
            <span className="t-card font-bold break-keep text-slate-900 [overflow-wrap:anywhere]">{t.keyword}</span>
          </div>
          <p className="t-sub text-slate-600">
            <Peek videos={t.hits.map((v) => rv.get(v.id)).filter((v): v is RadarVideo => v !== undefined)} title={t.keyword} basis={`${basis} 제목에 나온 영상`} kind="topic">
              {t.channels}개 채널 · 최고 {fmt(t.topViews)}회 · 평균 {fmt(t.avgViews)}회
            </Peek>
          </p>
          <p className="t-sub break-keep text-slate-600 [overflow-wrap:anywhere]">
            대표 영상{' '}
            <a href={t.top.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-700 hover:underline">
              {t.top.title}
            </a>{' '}
            <span className="text-slate-400">({t.top.channelName})</span>
          </p>
          <ul className="flex flex-col gap-1.5 border-t border-slate-100 pt-2" aria-label="제목 아이디어">
            {t.ideas.map((idea) => (
              <li key={idea} className="flex min-w-0 items-center gap-2" data-testid="yt-idea">
                <span className="t-sub min-w-0 flex-1 break-keep text-slate-800 [overflow-wrap:anywhere]">{idea}</span>
                <Button size="sm" variant="ghost" onClick={() => onCopy(idea)} aria-label={`제목 복사 — ${idea}`} data-testid="yt-idea-copy">
                  <ClipboardCopy aria-hidden="true" className="size-4" /> 복사
                </Button>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  )
}

function Row3({ a, b, c }: { a: ReactNode; b: ReactNode; c: ReactNode }) {
  return (
    <>
      <span className="t-sub min-w-0 break-keep text-slate-800 [overflow-wrap:anywhere]">{a}</span>
      <span className="t-sub text-right font-semibold whitespace-nowrap text-slate-900 tabular-nums">{b}</span>
      <span className="t-sub text-right whitespace-nowrap text-slate-600 tabular-nums">{c}</span>
    </>
  )
}

function StatList({ stats }: { stats: GroupStat[] }) {
  const top = bestOf(stats)
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-4 gap-y-1.5">
      <span className="t-meta text-slate-400" />
      <span className="t-meta text-right font-semibold text-slate-500">평균 조회수</span>
      <span className="t-meta text-right font-semibold text-slate-500">영상 · 최고</span>
      {stats.map((g) => (
        <Row3 key={g.label} a={<>{top && g.label === top.label && stats.length > 1 ? <span className="mr-1 font-bold text-red-600">1위</span> : null}{g.label}</>} b={`${fmt(g.avg)}회`} c={`${g.count}편 · ${shortNum(g.max)}`} />
      ))}
    </div>
  )
}
