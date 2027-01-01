/**
 * supabase 데이터 모드 앱 진입점.
 * 부트스트랩 상태에 따라 설정오류/연결오류/초기화 화면을 먼저 처리하고,
 * 그 외에는 인증·워크스페이스 가드가 포함된 라우터를 렌더한다.
 * 조용히 local 모드로 fallback 하지 않는다.
 */

import { putBackBase } from '../lib/backBase'
import { Suspense, type ReactNode } from 'react'
import { Navigate, RouterProvider, createBrowserRouter } from 'react-router-dom'
import { getSupabaseClient } from '../lib/supabase/client'
import { RepositoryProvider } from '../repositories/async/RepositoryProvider'
import { AuthProvider, useAuth } from '../auth/AuthProvider'
import {
  ConfigurationErrorScreen,
  ConnectionErrorScreen,
  InitializingScreen,
  NoAccessScreen,
  StorageBlockedScreen,
} from '../auth/ui/BootstrapScreens'
import { WorkspaceOnboarding } from '../auth/ui/WorkspaceOnboarding'
import { LoginPage } from '../auth/ui/LoginPage'
import { SignupPage } from '../auth/ui/SignupPage'
import { ForgotPasswordPage } from '../auth/ui/ForgotPasswordPage'
import { ResetPasswordPage } from '../auth/ui/ResetPasswordPage'
import { JoinPage } from '../auth/ui/JoinPage'
import { afterSignInPath } from '../auth/workspaceStorage'
import { appRouteChildren, legalRoutes, PublicGrantFinder, publicSurveyRoute, publicTestRoute } from './appRouteChildren'
import { RouteErrorScreen } from '../components/layout/RouteErrorScreen'
import { loadShellChunks } from './shellChunks'
import { soonPage } from './soonPage'

/**
 * D-590 앱 뼈대(메뉴 · 머리줄 · 찾기 · 알림과 거기 딸린 판정 규칙들)는 로그인한 뒤에만 쓴다 — 로그인 화면이 같이 받지 않게 조각으로 뗐다.
 * 이미 로그인해 둔 브라우저는 App.tsx 가 첫 조각을 읽자마자 미리 받기 시작한다(app/shellChunks).
 */
const AppShell = soonPage('shell', loadShellChunks)

/** 로그인·회원가입 등 게스트 전용 라우트 가드 (로그인 상태면 홈으로) */
function GuestOnly({ children }: { children: ReactNode }) {
  const { bootstrap } = useAuth()
  if (bootstrap.status === 'ready' || bootstrap.status === 'authenticated_no_workspace' || bootstrap.status === 'no_access' || bootstrap.status === 'storage_blocked') {
    // D-223 초대 링크로 왔다가 로그인 · 가입한 사람은 그 초대 화면으로(예전에는 홈 → '접근 권한 없음' 에 갇혔다)
    return <Navigate to={afterSignInPath()} replace />
  }
  return <>{children}</>
}

/** 보호 경로 셸 — 세션·워크스페이스가 준비된 경우에만 AppShell 을 연다. */
function ProtectedShell() {
  const { bootstrap, currentWorkspaceId, signOut, session } = useAuth()
  if (bootstrap.status === 'unauthenticated') {
    return <Navigate to="/login" replace />
  }
  // D-162: 접근 목록에 없는 계정 · 다른 계정 자료가 남은 브라우저 — 앱을 열지 않는다
  if (bootstrap.status === 'no_access') return <NoAccessScreen onSignOut={() => void signOut()} email={session?.user.email ?? ''} name={typeof session?.user.user_metadata?.display_name === 'string' ? session.user.user_metadata.display_name : ''} />
  if (bootstrap.status === 'storage_blocked') return <StorageBlockedScreen onSignOut={() => void signOut()} />
  if (bootstrap.status === 'authenticated_no_workspace') {
    return <WorkspaceOnboarding />
  }
  if (bootstrap.status !== 'ready') {
    return <InitializingScreen />
  }
  return (
    <RepositoryProvider
      mode="supabase"
      supabaseClient={getSupabaseClient()}
      workspaceId={currentWorkspaceId ?? undefined}
    >
      <Suspense fallback={<InitializingScreen />}>
        <AppShell />
      </Suspense>
    </RepositoryProvider>
  )
}

// 라우터를 만들기 전에 — 휴대폰 첫 화면에서 뒤로가기가 창부터 닫게
putBackBase()

const supabaseRouter = createBrowserRouter([
  { path: '/grants/find', errorElement: <RouteErrorScreen />, element: <PublicGrantFinder /> },
  publicSurveyRoute,
  publicTestRoute,
  ...legalRoutes,
  { path: '/login', element: <GuestOnly><LoginPage /></GuestOnly> },
  { path: '/signup', element: <GuestOnly><SignupPage /></GuestOnly> },
  { path: '/forgot-password', element: <GuestOnly><ForgotPasswordPage /></GuestOnly> },
  { path: '/reset-password', element: <ResetPasswordPage /> },
  { path: '/join/:inviteToken', element: <JoinPage /> },
  { element: <ProtectedShell />, errorElement: <RouteErrorScreen />, children: appRouteChildren },
])

function SupabaseAppInner() {
  const { bootstrap, refreshWorkspaces } = useAuth()
  if (bootstrap.status === 'configuration_error') {
    return <ConfigurationErrorScreen detail={bootstrap.detail} missingKeys={bootstrap.missingKeys} />
  }
  if (bootstrap.status === 'connection_error') {
    return <ConnectionErrorScreen detail={bootstrap.detail} onRetry={() => void refreshWorkspaces()} />
  }
  if (bootstrap.status === 'initializing') {
    return <InitializingScreen />
  }
  return <RouterProvider router={supabaseRouter} />
}

export function SupabaseApp() {
  return (
    <AuthProvider>
      <SupabaseAppInner />
    </AuthProvider>
  )
}
