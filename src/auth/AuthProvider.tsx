/**
 * 인증·부트스트랩 컨텍스트.
 *
 * - local 모드: 로그인 없이 즉시 ready. Stage 1~11 동작에 아무 영향 없음.
 * - supabase 모드: 세션·워크스페이스를 확인해 부트스트랩 상태를 노출한다.
 *   조용히 local 로 fallback 하지 않으며, 설정·연결 오류를 명시적 상태로 표시한다.
 *
 * UI 는 이 컨텍스트만 사용하고 Supabase SDK 를 직접 호출하지 않는다.
 */

import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { Session } from '@supabase/supabase-js'
import { getDataModeConfig } from '../data/dataMode'
import {
  configurationErrorState,
  connectionErrorState,
  initializingState,
  localReadyState,
  noAccessState,
  noWorkspaceState,
  readyState,
  storageBlockedState,
  unauthenticatedState,
  type BootstrapState,
} from './bootstrap'
import { fetchMyAccess, fetchMyAudience, fetchMyCapabilities, fetchPilotViews, type OsAccess, type PilotView } from './osAccess'
import { setCustomerAudience } from '../config/customerAudience'
import { vaultSignOut, vaultSwitchTo } from './storageVault'
import { identityFromSession } from './currentUser'
import { clearSwitchTarget, rememberAccount } from './recentAccounts'
import { getCurrentSession, onAuthStateChange, signOut as authSignOut } from './authService'
import { listMyWorkspaces, type WorkspaceMembership } from './workspaceService'
import { AuthContext, type AuthContextValue } from './authContext'
import { readStoredWorkspace as safeReadWorkspace, writeStoredWorkspace as safeWriteWorkspace } from './workspaceStorage'


export function AuthProvider({ children }: { children: ReactNode }) {
  const cfg = getDataModeConfig()
  const isLocal = cfg.mode === 'local'

  const [bootstrap, setBootstrap] = useState<BootstrapState>(() =>
    isLocal ? localReadyState() : initializingState('supabase'),
  )
  const [session, setSession] = useState<Session | null>(null)
  const [workspaces, setWorkspaces] = useState<WorkspaceMembership[]>([])
  const [access, setAccess] = useState<OsAccess | null>(null)
  const [pilotViews, setPilotViews] = useState<PilotView[]>([])
  const [capabilities, setCapabilities] = useState<string[] | null>([])
  const [currentWorkspaceId, setCurrentWorkspaceId] = useState<string | null>(() => safeReadWorkspace())
  const mounted = useRef(true)
  /** D-162: 지금 로그인한 사람 — 다른 창에서 사람이 바뀌면 새로 연다 */
  const userRef = useRef<string | null>(null)
  /** D-223 시작 확인이 끝까지 갔는가(앱 · 권한 없음 · 작업공간 없음) — 끝났으면 같은 사람의 신호로 다시 돌리지 않는다 */
  const settled = useRef(false)

  const resolveForSession = useCallback(
    async (nextSession: Session | null) => {
      if (!nextSession) {
        setCustomerAudience(false)
        if (mounted.current) {
          setAccess(null)
          setBootstrap(unauthenticatedState('supabase'))
        }
        return
      }
      try {
        // D-1085 내 작업공간 목록은 등급을 묻는 동안 같이 받아 둔다(읽기만 — 누구 것이 보이는지는 서버가 정한다). 쓰는 것은 등급을 확인한 뒤.
        // 예전에는 넷을 하나씩 차례로 물어, 휴대폰에서는 앱을 열 때마다 그만큼 더 기다렸다
        const mineSoon = listMyWorkspaces()
        mineSoon.catch(() => undefined)
        // D-162: 이 계정이 내부 OS 를 쓸 수 있는가(서버가 정한다) — 이메일로 비교하지 않는다
        const tier = await fetchMyAccess()
        if (!mounted.current) return
        setAccess(tier)
        if (tier === 'none') {
          settled.current = true
          setBootstrap(noAccessState('supabase'))
          return
        }
        // D-162: 이 브라우저의 사람별 값(도구 입력 · 작성 중인 글 · 쉬는 날 …)을 이 사람 것으로 바꿔 끼운다 — 지우지 않고 옮긴다
        const vault = vaultSwitchTo(nextSession.user.id, tier === 'pilot' ? 'pilot' : 'full')
        if (vault.blocked) {
          // 앞사람 값을 다 옮기지 못했다 — 누구에게도 앱을 열지 않고(새로 열기를 되풀이하지도 않고) 저장 공간을 비우라고 알린다
          setBootstrap(storageBlockedState('supabase'))
          return
        }
        if (vault.changed) {
          // 화면 모듈이 앞사람 값을 기억하지 않게 — 한 번 새로 연다(다음에는 바꿀 것이 없어 그대로 지나간다)
          window.location.reload()
          return
        }
        const [rows, views, caps, audience] = await Promise.all([
          mineSoon,
          // D-164: 대표면 바로 볼 수 있는 팀장 화면 목록(0020 전이면 빈 목록)
          tier === 'full' ? fetchPilotViews() : [],
          // 대표 AI 전략실 등 기능 권한(0021) — full 만 묻는다(Pilot 은 서버도 빈 목록)
          tier === 'full' ? fetchMyCapabilities() : [],
          // D-562 외부 구독 고객이면 전문 모듈 묶음을 메뉴 · 주소에서 닫는다(Pilot 등급만 묻는다 — 대표 · 내부 팀장은 그대로)
          tier === 'pilot' ? fetchMyAudience() : ('internal' as const),
        ])
        // 같은 작업공간의 다른 구성원 줄도 읽히므로 내 줄만(대표가 팀장 작업공간에 들어가 있어도 역할이 섞이지 않게)
        const memberships = rows.filter((m) => m.userId === nextSession.user.id)
        if (!mounted.current) return
        setCustomerAudience(audience === 'customer')
        setWorkspaces(memberships)
        setPilotViews(views)
        setCapabilities(caps)
        if (memberships.length === 0) {
          // 0019 전(legacy)에는 새 작업공간을 만들지 않는다 — 공개 사이트 가입자가 내부 OS 를 여는 길을 막는다
          settled.current = true
          setBootstrap(tier === 'legacy' ? noAccessState('supabase') : noWorkspaceState('supabase'))
          return
        }
        // 저장된 선택이 유효하면 유지, 아니면 내가 주인인 가장 오래된 작업공간(목록 순서는 서버마다 다르다)
        const stored = safeReadWorkspace()
        const valid = memberships.find((m) => m.workspaceId === stored)
        const owned = memberships
          .filter((m) => m.workspace?.ownerId === nextSession.user.id)
          .sort((a, b) => (a.workspace?.createdAt ?? '').localeCompare(b.workspace?.createdAt ?? ''))
        const chosen = valid?.workspaceId ?? owned[0]?.workspaceId ?? memberships[0].workspaceId
        setCurrentWorkspaceId(chosen)
        safeWriteWorkspace(chosen)
        // D-184: 이 기기에서 연 계정(이메일 · 이름만, 비밀번호 없음) — 다음에 로그인 화면 · 메뉴에서 눌러 바꾼다
        const who = identityFromSession(nextSession.user, owned.length > 0 ? 'owner' : memberships.find((m) => m.workspaceId === chosen)?.role, tier)
        rememberAccount({ email: nextSession.user.email, name: who.name === '사용자' ? '' : who.name, title: who.title })
        clearSwitchTarget()
        settled.current = true
        setBootstrap(readyState('supabase'))
      } catch {
        if (mounted.current) {
          setBootstrap(connectionErrorState('supabase', '내 작업공간을 불러오지 못했어요.'))
        }
      }
    },
    [],
  )

  useEffect(() => {
    mounted.current = true
    if (isLocal) return () => { mounted.current = false }

    // 설정 오류(anon 자리 service_role 등)는 연결 시도 전에 차단
    if (cfg.configError) {
      setBootstrap(configurationErrorState('supabase', cfg.configError, cfg.missingKeys))
      return () => { mounted.current = false }
    }

    let unsub: (() => void) | undefined
    ;(async () => {
      try {
        const current = await getCurrentSession()
        if (!mounted.current) return
        userRef.current = current?.user.id ?? null
        setSession(current)
        await resolveForSession(current)
        unsub = onAuthStateChange((next) => {
          // D-162: 다른 창에서 로그아웃 · 로그인이 바뀜 — 사람별 값을 넣어 두고 새로 연다(앞사람 값이 화면에 남지 않게)
          const prevUser = userRef.current
          userRef.current = next?.user.id ?? null
          if (prevUser && (!next || next.user.id !== prevUser)) {
            vaultSignOut(window.localStorage, window.sessionStorage, prevUser)
            window.location.replace('/login')
            return
          }
          setSession(next)
          // D-223 같은 사람의 신호(탭을 다시 볼 때마다 오는 '로그인됨' · 한 시간마다 토큰 새로 받기 · 다른 탭이 열릴 때)는 세션만 바꾼다.
          // 예전에는 그때마다 시작 확인을 처음부터 다시 돌려, 다른 탭에서 고른 작업공간(팀장 화면 등)으로 이 탭이 새로 열지 않은 채 옮겨 가
          // 쓰던 것이 그쪽에 저장되거나, 잠깐 끊기면 쓰던 화면이 통째로 '연결에 실패했습니다' 로 바뀌었다. 첫 확인이 실패한 경우만 다시 확인한다.
          if (prevUser && next && next.user.id === prevUser && settled.current) return
          void resolveForSession(next)
        })
      } catch {
        if (mounted.current) {
          setBootstrap(connectionErrorState('supabase', '서버에 연결하지 못했어요.'))
        }
      }
    })()

    return () => {
      mounted.current = false
      unsub?.()
    }
    // cfg 는 앱 실행 중 불변(1회 계산 캐시)
  }, [isLocal, cfg, resolveForSession])

  const selectWorkspace = useCallback((workspaceId: string) => {
    setCurrentWorkspaceId(workspaceId)
    safeWriteWorkspace(workspaceId)
  }, [])

  const refreshWorkspaces = useCallback(async () => {
    await resolveForSession(session)
  }, [resolveForSession, session])

  const signOut = useCallback(async () => {
    safeWriteWorkspace(null)
    // D-162: 사람별 값을 이 사람 금고로 넣고(지우지 않음) 로그아웃 — 그다음 화면을 새로 연다(메모리에 남은 앞사람 값까지 비운다)
    vaultSignOut(window.localStorage, window.sessionStorage, userRef.current)
    userRef.current = null
    await authSignOut()
    setSession(null)
    setWorkspaces([])
    setCurrentWorkspaceId(null)
    setAccess(null)
    setBootstrap(unauthenticatedState('supabase'))
    window.location.replace('/login')
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      bootstrap,
      session,
      workspaces,
      currentWorkspaceId,
      access,
      pilotViews,
      capabilities,
      selectWorkspace,
      refreshWorkspaces,
      signOut,
    }),
    [bootstrap, session, workspaces, currentWorkspaceId, access, pilotViews, capabilities, selectWorkspace, refreshWorkspaces, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth 는 AuthProvider 안에서만 사용할 수 있습니다.')
  return ctx
}
