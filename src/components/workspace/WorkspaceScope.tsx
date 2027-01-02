import type { ReactNode } from 'react'
import { ensureCustomServiceCatalog } from '../../services/customServiceService'
import { getDataModeConfig } from '../../data/dataMode'
import { useAuth } from '../../auth/AuthProvider'

export interface WorkspaceContextValue {
  /** supabase 모드의 현재 워크스페이스. local 모드는 null */
  workspaceId: string | null
  /** 로그인 사용자 id. local 모드는 null */
  userId: string | null
}

/**
 * 두 데이터 모드에서 같은 화면 코드를 쓰기 위한 얇은 경계.
 * local 모드는 AuthProvider 가 없으므로 훅을 부르지 않고 null 을 준다.
 * (모든 운영 화면이 반복하던 `mode === 'supabase' ? <Cloud/> : <Content/>` 분기를 한곳으로 모은다.)
 */
export function WorkspaceScope({ children }: { children: (ctx: WorkspaceContextValue) => ReactNode }) {
  if (getDataModeConfig().mode === 'supabase') return <CloudScope>{children}</CloudScope>
  // D-1126 연습 모드도 같게 — 직접 만든 업무의 이름을 모르면 고객 글에서 그 일이 빠진다
  ensureCustomServiceCatalog(null)
  return <>{children({ workspaceId: null, userId: null })}</>
}

function CloudScope({ children }: { children: (ctx: WorkspaceContextValue) => ReactNode }) {
  const { currentWorkspaceId, session } = useAuth()
  // D-171: 작업공간이 바뀌면 직접 만든 업무 항목 목록도 그 작업공간 것으로(다른 사람 항목이 남지 않게)
  ensureCustomServiceCatalog(currentWorkspaceId)
  return <>{children({ workspaceId: currentWorkspaceId, userId: session?.user.id ?? null })}</>
}
