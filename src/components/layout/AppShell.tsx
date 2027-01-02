import { Suspense, lazy, useContext, useEffect, useState, useSyncExternalStore } from 'react'
import { PageTools, PageToolsProvider } from './PageTools'
import { AuthContext } from '../../auth/authContext'
import { loadBrand } from '../../services/brandProfile'
import { setMarketingCustomer } from '../../services/marketing/persona'
import { GuideLayer } from '../guide/GuideLayer'
import { installErrorReporter } from '../../services/support'
import { primePilotMarketingScreens, setPilotMarketing, setPilotMarketingScreens, usePilotMarketing, usePilotMarketingScreens } from '../../config/pilotMarketing'
import { useCustomerAudience } from '../../config/customerAudience'
import { fetchAssistStatus } from '../../services/aiAssist/client'
import { Outlet, useLocation } from 'react-router-dom'
import { Header } from './Header'
import { Sidebar } from './Sidebar'
import { MobileNav } from './MobileNav'
import { MoreSheet } from './MoreSheet'
import { DemoTourProvider } from '../demo/DemoTourProvider'
import { TutorialProvider } from '../tutorial/TutorialProvider'
import { ActiveProjectProvider } from '../../context/ActiveProjectProvider'
import { RouteProjectSync } from '../../context/RouteProjectSync'
import { ContentErrorBoundary } from './ContentErrorBoundary'
import { StorageFullNotice } from './StorageFullNotice'
import { ModuleOverwroteNotice } from './ModuleOverwroteNotice'
import { AiStoreEvictedNotice } from './AiStoreEvictedNotice'
import { ClientConflictNotice } from './ClientConflictNotice'
import { BillingLockLine } from './BillingLockLine'
import { ScrollTopButton } from './ScrollTopButton'
import { JobDock } from './JobDock'
import { subscribeWeekRunLoaded, weekRunLoaded } from '../../services/marketing/weekRunFlag'

// D-479 1주일치를 실제로 돌렸을 때만 진행 표시 부품을 받아 온다(첫 접속에 1주일치 · AI 지시문 · 판정 엔진을 함께 받지 않게)
// D-1136 전화하고 돌아왔을 때만 받는다
const CallBackHost = lazy(() => import('../ops/CallBackHost').then((m) => ({ default: m.CallBackHost })))
const WeekRunDock = lazy(() => import('./WeekRunDock').then((m) => ({ default: m.WeekRunDock })))
import { BackToCloseGuard } from '../../lib/backToClose'
import { useScrollMemory } from '../../lib/scrollMemory'
import { EntitlementsProvider } from '../../lib/entitlementsContext'
import { ModuleBoundary } from '../modules/ModuleBoundary'
import { useIsPilot, useViewingPilot } from '../../auth/osAccess'
import { isCapabilityHiddenPath, isPilotHiddenPath } from '../../config/moduleRegistry'
import { useCapabilitySet } from '../../auth/ownerAiAccess'
import { NotFoundState } from '../ui/NotFoundState'
import { FrameBridge } from './DeviceView'
import { ViewingPilotBanner } from './ViewAsSwitch'
import { ConsentRequestNotice, ViewingConsentLine } from './ViewConsent'
import { Breadcrumbs } from './Breadcrumbs'
import { setBuiltinServicesHidden } from '../../content/clientOpsCatalog'
import { CONTENT_WIDTH_PX, useContentWidth } from '../../lib/contentWidth'
import { useSideAi } from '../../lib/sideAi'
import { SideDock } from './SideDock'
import { ScreenAiRecorder } from '../assistant/ScreenAiRecorder'
import { SideAiButton } from './SideAiButton'
import { NewVersionBar } from './NewVersionBar'
import { ArrangeButton } from '../ui/arrange'
import { ChatModeButton } from '../chat/ChatModeButton'
import { PageChatLauncher, PageChatSheet } from '../chat/PageChat'
import { isMarketingArea } from '../../lib/marketingArea'
import { LayoutCloudSync } from './LayoutCloudSync'
import { useAiAssistAccess } from '../../auth/ownerAiAccess'
import { setAllowedProviders, setCheapOnly } from '../../services/aiAssist/store'
import { setFailReportOn } from '../../services/aiAssist/failReport'
import { useNotifier } from './useNotifier'
import { useCallBack } from './useCallBack'

function PilotRouteGuard({ pathname, children }: { pathname: string; children: React.ReactNode }) {
  const pilot = useIsPilot()
  // D-188: 팀장 화면은 기본 업무 6종을 빼고 그린다(화면 목록만 — 업체 기록은 그대로). 화면을 그리기 전에 정한다
  setBuiltinServicesHidden(pilot)
  // 대표 AI 전략실처럼 기능 권한이 필요한 화면 — 권한이 없으면(팀장 · 권한 없는 구성원) 직접 주소로도 없는 화면
  const caps = useCapabilitySet()
  // D-564 마케팅 화면은 팀장 등급이면 열린다(값이 바뀌면 다시 판단 — isPilotHiddenPath 가 본다). AI 단추만 서버 답을 기다린다
  usePilotMarketingScreens()
  // D-562 외부 구독 고객이면 전문 모듈 주소도 닫힌다 — 값이 바뀌면 다시 판단한다(isPilotHiddenPath 가 본다)
  useCustomerAudience()
  if ((pilot && isPilotHiddenPath(pathname)) || isCapabilityHiddenPath(pathname, caps)) {
    return <NotFoundState title="화면을 찾지 못했습니다" description="주소가 바뀌었거나 없는 화면입니다." backTo="/" backLabel="오늘로" />
  }
  return <>{children}</>
}

function ShellFallback() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <span className="text-sm text-slate-400">불러오는 중…</span>
    </div>
  )
}

export function AppShell() {
  // D-188: 머리줄 · 메뉴 숫자까지 같은 목록을 보게 — 화면을 그리는 맨 위에서 먼저 정한다
  setBuiltinServicesHidden(useIsPilot())
  // D-257 팀장(대표가 팀장 화면으로 볼 때도)은 AI 회사 Gemini 만 — 모델 고르기 · 고른 것 읽기가 같이 따른다
  // D-614 대표 지시: 내부 팀장은 Gemini · GPT · Claude 셋 — 회사마다 가장 싼 모델 하나만. 외부 구독 고객은 그대로 Gemini 만
  //       (개인정보처리방침 초안의 국외 이전 회사가 Google 하나 — 고객에게 늘리려면 방침부터)
  const assistAccess = useAiAssistAccess()
  const customerScreen = useCustomerAudience()
  setAllowedProviders(assistAccess === 'pilot' ? (customerScreen ? ['gemini'] : ['gemini', 'openai', 'anthropic']) : null)
  const cheapOnly = assistAccess === 'pilot' && !customerScreen
  setCheapOnly(cheapOnly)
  // 대표가 팀장 화면으로 볼 때 — 가장 싼 모델 이름을 먼저 받아 둔다(대표가 고른 비싼 모델이 이 보기에서 쓰이지 않게). 팀장 본인은 아래 마케팅 확인이 같이 받는다
  const viewingAsPilot = useViewingPilot() !== null
  // D-676 AI 가 운영 쪽 문제로 멈추면 운영자 받은함에 한 줄 — 진짜 팀장 · 구독 고객 계정일 때만(대표가 팀장 화면으로 볼 때는 보내지 않는다)
  setFailReportOn(assistAccess === 'pilot' && !viewingAsPilot)
  useEffect(() => {
    if (cheapOnly && viewingAsPilot) void fetchAssistStatus().catch(() => undefined)
  }, [cheapOnly, viewingAsPilot])
  const [mobileOpen, setMobileOpen] = useState(false)
  // D-568 팀장 · 구독 고객 계정의 잡히지 않은 오류(눌러도 아무 일도 안 일어나는 종류)를 운영자에게 — 오류 글 · 화면 주소만.
  //       대표 자신의 화면은 달지 않는다. 문의 창구(0025)가 없으면 첫 오류 때 한 번 물어보고 그만둔다.
  const shellAuth = useContext(AuthContext)
  const reportErrors = !!shellAuth?.session && shellAuth.access === 'pilot'
  useEffect(() => (reportErrors ? installErrorReporter() : undefined), [reportErrors])
  const weekLoaded = useSyncExternalStore(subscribeWeekRunLoaded, weekRunLoaded)
  // D-295 휴대폰 아래 메뉴 '더보기' = 아래에서 올라오는 판(왼쪽 위 ☰ 는 예전 서랍 그대로)
  const [moreOpen, setMoreOpen] = useState(false)
  const location = useLocation()
  const customerView = location.pathname === '/customer-view' || location.pathname.startsWith('/customer-view/')
  const contentWidth = useContentWidth()
  // D-254 오른쪽에 AI 옆 창을 붙였으면 덮이는 만큼 화면을 왼쪽으로 비킨다(창이 닫히면 0)
  const sideAi = useSideAi()
  // 맨 위로 단추 · 알림도 옆 창 밑에 숨지 않게(fixed 라 본문 여백을 모른다)
  useEffect(() => {
    const root = document.documentElement.style
    root.setProperty('--side-reserve', `${sideAi.reserve}px`)
    return () => root.setProperty('--side-reserve', '0px')
  }, [sideAi.reserve])

  // 화면이 바뀌면 모바일 메뉴를 닫고 맨 위로 — 뒤로 · 앞으로 온 것이면 보던 자리로 (D-124)
  useScrollMemory(() => setMobileOpen(false))

  // SAAS-1 이 작업공간의 브랜드 · AI 설정을 미리 읽어 둔다 — AI 요청마다 같이 간다(설정 화면을 열지 않아도)
  const auth = useContext(AuthContext)
  const brandWorkspace = auth?.currentWorkspaceId ?? null
  // SAAS-2 마케팅 화면이 누구 이름으로 쓰는지(팀장 · 구독 고객 = 그 사람 브랜드) — 화면을 그리기 전에 정한다
  const access = auth?.access ?? null
  // D-601 대표가 팀장 화면으로 볼 때도 마케팅 · 브랜딩을 연다(대표 2026-11-12 "내 아이디에서 왔다갔다 해도 보이게").
  //   - 보이는 것은 팀장 작업공간의 마케팅(클라우드 자료가 작업공간별) · 팀장 브랜드 이름(고객 쪽 말투) — 대표 채널 · AX 기본값은 안 섞인다.
  //   - 화면들은 이 보기에서 읽기만(readOnly = useViewingPilot) — 대표 자료가 팀장 작업공간으로 올라가지 않는다.
  //   - D-614 AI 단추는 팀장 화면 그대로 보인다(useMarketingAiOn) — 답은 글 칸에만 들어가고 저장은 readOnly 가 막는다 · 모델은 회사마다 가장 싼 것만.
  const viewingPilot = useViewingPilot() !== null
  const marketingAsPilot = access === 'pilot' || viewingPilot
  setMarketingCustomer(marketingAsPilot)
  // D-564 마케팅 화면(메뉴 · 주소)은 팀장 등급 계정이면 연다 — 그리기 전에 값을 맞춘다(D-601 대표가 팀장 화면으로 볼 때도)
  primePilotMarketingScreens(marketingAsPilot)
  usePilotMarketingScreens()
  // SAAS-2 마케팅을 고객에게 열지는 서버가 정한다(사용량 장부가 준비된 계정만) — 메뉴가 이 값을 따라 다시 그려진다
  usePilotMarketing()
  // D-562 외부 구독 고객 여부 — 메뉴(전문 모듈 묶음)가 이 값을 따라 다시 그려진다
  useCustomerAudience()
  useEffect(() => {
    setPilotMarketingScreens(marketingAsPilot)
  }, [marketingAsPilot])
  useEffect(() => {
    if (access !== 'pilot') {
      setPilotMarketing('closed')
      return
    }
    let alive = true
    setPilotMarketing('unknown')
    fetchAssistStatus()
      .then((s) => alive && setPilotMarketing(s.marketing === true ? 'open' : 'closed'))
      .catch(() => alive && setPilotMarketing('closed'))
    return () => {
      alive = false
    }
  }, [access])
  useEffect(() => {
    void loadBrand(brandWorkspace).catch(() => {})
  }, [brandWorkspace])
  // D-906 먼저 알려 주기 — 설정을 켠 기기에서만 알림 조각을 받아 돌린다(대표가 팀장 화면으로 볼 때 · 고객 화면 보기 동안은 돌지 않는다 — 내 일이 아니다)
  useNotifier(brandWorkspace, !viewingPilot && !customerView)
  // D-1136 [전화] 를 누르고 돌아왔는지 — 대표가 팀장 화면을 볼 때 · 고객 화면 보기 동안은 묻지 않는다
  const callBack = useCallBack(!viewingPilot && !customerView)

  return (
    <EntitlementsProvider>
    <ActiveProjectProvider>
      <RouteProjectSync />
      <BackToCloseGuard />
      {/* D-164: 보기 무대(iframe) 안에서 주소 · 저장을 바깥과 맞춘다 */}
      <FrameBridge />
      {/* D-485 화면 꾸미기 — 이 사람의 모든 기기에서 같게(클라우드) */}
      <LayoutCloudSync />
      {/* D-565 메뉴 · 목차에 마우스를 올리면 안내 카드(무엇 · 왜 · 효과 · 앞으로) */}
      <GuideLayer />
      <DemoTourProvider>
      {/* D-185: 안내 영상 — 팀장님 로그인 때 먼저 · 다시 보기는 설정 › 계정 · 보기(D-296) */}
      <TutorialProvider>
      <PageToolsProvider>
      <div className="flex min-h-screen">
        {/* D-256 메뉴 폭(넓게 · 아이콘 · 숨김)은 메뉴가 스스로 기억한다 — 경계선 끌기 · [사이드바 접기] */}
        {/* D-701 고객 화면 보기(/customer-view) 동안은 대표 메뉴(왼쪽 · 휴대폰 아래)를 감춘다 — 고객이 보는 화면만(고객 화면에는 대표 메뉴가 없다) */}
        {!customerView && <Sidebar mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />}
        <div className="flex min-w-0 flex-1 flex-col">
          <Header onOpenMobileMenu={customerView ? undefined : () => setMobileOpen(true)} />
          {/* D-261 오른쪽 판(--dock-w) · 옆 창(reserve)은 머리줄(시각 · 찾기) 아래에만 놓인다 — 머리줄은 그대로, 본문만 그만큼 비킨다 */}
          <div className="flex min-w-0 flex-1 flex-col transition-[padding] duration-200 ease-out motion-reduce:transition-none lg:pr-(--dock-w)" style={sideAi.reserve ? { paddingRight: `calc(${sideAi.reserve}px + var(--dock-w, 0px))` } : undefined} data-side-reserve={sideAi.reserve || undefined}>
          {/* 하단 여백: 시연 안내 바가 본문을 가리지 않도록 확보 */}
          {/* pb-safe-nav: 하단 내비게이션과 iOS 홈 인디케이터가 본문 마지막 줄을 가리지 않게 한다 */}
          {/* D-201: PC 본문 폭 — 머리줄 [폭] 단추로 좁게 · 보통(기본) · 넓게. 화면이 더 좁으면 바뀌는 것 없음 */}
          <main
            className="pb-safe-nav mx-auto w-full flex-1 px-4 py-5 sm:px-6 lg:px-10 lg:py-9 2xl:px-14"
            // D-558 고객 관리 PC 왼쪽 업체 목록은 고른 본문 폭 밖에 — 목록이 펴져 있으면 그 폭만큼(--side-list-extra) 더 넓힌다(업체 화면은 고른 폭 그대로)
            style={{ maxWidth: `calc(${CONTENT_WIDTH_PX[contentWidth]}px + var(--side-list-extra, 0px))` }}
            data-content-width={contentWidth}
            // D-507 마케팅 · 브랜딩(60대 이상 — 글자 · 대비를 이 안에서만 키운다)
            data-area={isMarketingArea(location.pathname) ? 'marketing' : undefined}
            // D-507 마케팅 · 브랜딩은 휴대폰에서 경로 줄을 접는다 — 머리줄이 이미 '영업 › 마케팅 · 브랜딩' · 목차 띠 · 업체 띠 · [← 뒤로] 가 지금 자리를 보여 준다(경로 줄이 2~3줄을 먹었다)
            data-crumbs-phone={isMarketingArea(location.pathname) ? 'off' : undefined}
          >
            {/* key: 화면이 바뀔 때마다 등장 효과를 한 번씩 다시 준다.
                모듈(/tools/<모듈>/<화면>) 안에서 화면만 바꿀 때는 그대로 둔다 — 원본 앱의 고른 고객·열린 창이 살아 있어야 한다 (D-93) */}
            <StorageFullNotice />
            <ModuleOverwroteNotice />
            {/* D-551 SYNC-4 AI 결과가 보관 한도(묶음 12 · 추천 40)에서 밀려났을 때 한 줄 */}
            <AiStoreEvictedNotice />
            {/* SYNC-2(D-547) 업체 저장이 부딪혔을 때 — 합쳐 저장했다는 한 줄 · 같은 칸이면 고르기(화면 아래 고정) */}
            <ClientConflictNotice />
            {/* D-749 구독 기간이 끝나 읽기만일 때 한 줄(구독 고객 · 대표가 읽기만을 켰을 때만) */}
            <BillingLockLine />
            {/* D-164: 대표가 팀장 화면을 보는 동안 */}
            <ViewingPilotBanner />
            {/* L-27 · D-608 고객 자료는 팀장 허락 동안만 — 대표: 허락 상태 · 요청 / 팀장: 받은 요청(서버 0026 이 없으면 둘 다 안 그림) */}
            <ViewingConsentLine />
            <ConsentRequestNotice />
            {/* D-235: 경로 줄 — 어디를 눌러 들어와도 지금 어디 안에 있는지(앞 칸을 누르면 그 단계로) */}
            {/* D-265 [ChatGPT 옆에 띄우기] — 본문 오른쪽 여백에 들어가면 그 여백(화면 고정), 아니면 이 줄 오른쪽(PC 만) */}
            {/* D-287 [화면 꾸미기] — 칸 순서 · 숨기기를 고를 수 있는 화면에서만(경로 줄 오른쪽 · 휴대폰도) */}
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <Breadcrumbs />
              </div>
              {/* D-627 [⋯] 이 화면 도구 — 화면 꾸미기 · 대화로 묻기 · 화면이 보낸 AI 도우미(와 그 질문)를 한 곳에 */}
              <PageTools>
                <ArrangeButton />
                {/* D-552 · D-628 이 화면에 대화창이 있고 닫혀 있을 때 — [대화로 묻기](오른쪽 판 · 휴대폰은 아래 판을 연다) */}
                <ChatModeButton />
              </PageTools>
              <SideAiButton />
            </div>
            <NewVersionBar />
            <div key={shellKeyOf(location.pathname)} className="ax-rise">
              {/* D-95: 한 화면이 넘어져도 사이드바·머리줄은 남는다. 다른 화면으로 옮기면 풀린다 */}
              <ContentErrorBoundary resetKey={location.pathname}>
                <Suspense fallback={<ShellFallback />}>
                  {/* D-127: 잠긴 모듈의 화면은 여기 한 곳에서 모듈 소개로 바꾼다 — 화면마다 요금제를 묻지 않는다 */}
                  <ModuleBoundary pathname={location.pathname}>
                    {/* D-162: Pilot 에게는 대표 전용 · 내부 화면을 주소로도 열지 않는다(없는 화면처럼) */}
                    <PilotRouteGuard pathname={location.pathname}>
                      <Outlet />
                    </PilotRouteGuard>
                  </ModuleBoundary>
                </Suspense>
              </ContentErrorBoundary>
            </div>
          </main>
          </div>
        </div>
        {!customerView && <MobileNav onOpenMore={() => setMoreOpen(true)} />}
        <MoreSheet open={moreOpen} onClose={() => setMoreOpen(false)} />
        {callBack && (
          <Suspense fallback={null}>
            <CallBackHost call={callBack.call} live={callBack.live} workspaceId={brandWorkspace} userId={auth?.session?.user.id ?? null} />
          </Suspense>
        )}
        <ScrollTopButton />
        {/* D-762 작업판 — 시킨 일(여러 개 동시) 진행 · 끝남이 어느 화면에서나 · 1주일치 진행도 같은 자리에 쌓는다 */}
        {!customerView && (
          <JobDock
            week={
              weekLoaded ? (
                <Suspense fallback={null}>
                  <WeekRunDock inline />
                </Suspense>
              ) : null
            }
          />
        )}
        <SideDock />
        {/* D-712 가운데 화면 AI 일 → 그 화면 대화 기록 · AI 한 일 */}
        <ScreenAiRecorder />
        {/* D-628 이 화면의 대화창 — 닫혀 있을 때 여는 단추(PC 오른쪽 끝 · 휴대폰 오른쪽 아래) · 휴대폰 아래 판 */}
        <PageChatLauncher />
        <PageChatSheet />
      </div>
      </PageToolsProvider>
      </TutorialProvider>
      </DemoTourProvider>
    </ActiveProjectProvider>
    </EntitlementsProvider>
  )
}

/**
 * 본문을 새로 그릴 기준 — 모듈 안의 화면 이동은 같은 것으로 본다.
 * D-636 특허 · 벤처(/patent-venture/…)도 한 묶음 — 첫 화면의 오른쪽 대화창(pv)을 진행판 · 명세서 쓰기 · 사업계획서가 이어 받는다.
 *   key 가 바뀌면 그 아래 Suspense 가 새것이 되어, 다음 화면 조각을 받는 동안 '불러오는 중…' 이 먼저 그려지고 앞 화면의 대화창이 빠진다
 *   → 오른쪽 판이 잠깐 사라졌다가(본문 폭도 넓어졌다 좁아짐) 다시 뜬다. 같은 key 면 화면 이동(전환)이 앞 화면을 띄운 채 기다렸다가 한 번에 바꾼다.
 *   같은 대화창을 여러 주소가 나눠 쓰는 묶음을 새로 만들면 여기에도 더한다.
 */
function shellKeyOf(pathname: string): string {
  const m = /^\/tools\/([^/]+)/.exec(pathname)
  if (m) return `/tools/${m[1]}`
  if (/^\/patent-venture(\/|$)/.test(pathname)) return '/patent-venture'
  return pathname
}
