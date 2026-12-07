/**
 * supabase 모드 전용 헤더 조각 (워크스페이스 선택기 + 사용자 메뉴).
 * 별도 모듈로 분리해 lazy import 함으로써 local 모드 entry 번들에 Supabase SDK 가
 * 포함되지 않게 한다.
 */

import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Building, Check, ChevronDown, Plus, Settings, UserRound } from 'lucide-react'
import { useDismissable } from '../../lib/useDismissable'
import { useToast } from '../ui/toastContext'
import { switchWorkspaceThenGo } from '../../auth/workspaceStorage'
import { useAuth } from '../../auth/AuthProvider'
import { createWorkspace } from '../../auth/workspaceService'
import { useCurrentUser } from './useCurrentUser'
import { AccountSwitchItems } from './AccountSwitch'
import { ViewAsSwitch, useHasViewChoices } from './ViewAsSwitch'
import { TutorialMenuItem } from '../tutorial/TutorialButton'

const ROLE_LABEL: Record<string, string> = { owner: '소유자', admin: '관리자', editor: '편집자', viewer: '뷰어' }

export function SupabaseWorkspaceSelector() {
  const { open, setOpen, containerRef } = useDismissable<HTMLDivElement>()
  const { workspaces, currentWorkspaceId, access } = useAuth()
  const { showToast } = useToast()
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const current = workspaces.find((w) => w.workspaceId === currentWorkspaceId)

  function handleSwitch(id: string) {
    if (id === currentWorkspaceId) {
      setOpen(false)
      return
    }
    setOpen(false)
    // 워크스페이스 전환 시 현재 화면을 홈으로 되돌려 이전 데이터 잔상을 막는다.
    switchWorkspaceThenGo(id, () => window.location.assign('/'))
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    if (busy || !name.trim()) return
    setBusy(true)
    try {
      const ws = await createWorkspace(name.trim())
      showToast('작업공간을 만들었습니다.')
      switchWorkspaceThenGo(ws.id, () => window.location.assign('/'))
    } catch (err) {
      showToast(err instanceof Error ? err.message : '작업공간을 만들지 못했습니다.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div ref={containerRef} className="relative min-w-0 max-w-[34vw] shrink">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        data-guide="fn-workspace"
        onClick={() => setOpen((v) => !v)}
        className="flex h-10 w-full min-w-0 cursor-pointer items-center gap-2 rounded-(--radius-control) border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:border-slate-300 hover:text-slate-900"
      >
        <Building aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
        <span className="truncate">{current?.workspace?.name ?? '작업공간'}</span>
        <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
      </button>
      {open && (
        <div className="absolute top-full left-0 z-30 mt-1.5 w-72 rounded-(--radius-card) border border-slate-200 bg-white p-1.5 shadow-(--shadow-overlay)">
          <ul role="listbox" aria-label="작업공간 선택" className="max-h-64 overflow-y-auto">
            {workspaces.map((ws) => (
              <li key={ws.workspaceId}>
                <button
                  type="button"
                  role="option"
                  aria-selected={ws.workspaceId === currentWorkspaceId}
                  onClick={() => handleSwitch(ws.workspaceId)}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"
                >
                  <span className="min-w-0 truncate">
                    {ws.workspace?.name ?? ws.workspaceId}
                    <span className="ml-1.5 text-[0.875rem] text-slate-400">{ROLE_LABEL[ws.role]}</span>
                  </span>
                  {ws.workspaceId === currentWorkspaceId && <Check aria-hidden="true" className="size-4 shrink-0 text-brand-600" />}
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-1 border-t border-slate-100 pt-1.5">
            {/* D-223 팀장(Pilot) 계정은 작업공간을 하나만 쓴다 — 서버가 늘 거절하는 단추를 보이지 않는다 */}
            {access === 'pilot' ? null : creating ? (
              <form onSubmit={handleCreate} className="flex items-center gap-1.5 px-1.5 py-1">
                <input
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="새 작업공간 이름"
                  className="h-8 min-w-0 flex-1 rounded-(--radius-control) border border-slate-300 px-2 text-[0.875rem]"
                />
                <button type="submit" disabled={busy} className="h-8 shrink-0 cursor-pointer rounded-(--radius-control) bg-brand-600 px-2.5 text-[0.875rem] font-medium text-white disabled:opacity-50">
                  만들기
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setCreating(true)}
                className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-brand-700 hover:bg-brand-50"
              >
                <Plus aria-hidden="true" className="size-4" /> 새 작업공간 만들기
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export function SupabaseUserMenu() {
  const { open, setOpen, containerRef } = useDismissable<HTMLDivElement>()
  const { session } = useAuth()
  const email = session?.user.email ?? ''
  // D-103: 이메일 대신 이름(없으면 대표 이름) — 사이드바 아래와 같은 이름
  const me = useCurrentUser()
  const initial = me.initial
  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label="사용자 메뉴"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex h-10 cursor-pointer items-center gap-2.5 rounded-(--radius-control) px-1.5 hover:bg-slate-100 sm:px-2"
      >
        <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-full bg-navy-900 text-[0.875rem] font-semibold text-white">
          {initial}
        </span>
        <span className="hidden max-w-[180px] text-left leading-tight xl:block">
          <span className="block truncate text-[0.875rem] font-semibold text-slate-800">{me.name}</span>
          <span className="block truncate text-[0.875rem] text-slate-400">{me.title}</span>
        </span>
        <ChevronDown aria-hidden="true" className="hidden size-4 text-slate-400 xl:block" />
      </button>
      {open && (
        <div className="absolute top-full right-0 z-30 mt-1.5 w-72 max-w-[calc(100vw-2rem)] rounded-(--radius-card) border border-slate-200 bg-white p-1.5 shadow-(--shadow-overlay)">
          <div className="border-b border-slate-100 px-3 py-2.5">
            <p className="truncate text-sm font-semibold text-slate-800">{me.name} {me.title}</p>
            <p className="truncate text-[0.875rem] text-slate-400">{email}</p>
          </div>
          {/* D-558 대표: "팀장 계정은 비밀번호를 잊어 못 들어가는데, 팀장이 보는 화면을 바로 보고 싶다 — 이름 아래에서 왔다 갔다" —
              설정 안쪽에 있던 [대표 | 팀장] 전환(D-164 · 다시 로그인 없이 팀장 작업공간을 그대로)을 이름 바로 아래에. 대표 계정에만 보인다 */}
          <ViewAsMenuRow />
          {/* D-754 내 정보 — 적어 두면 AI 가 기억하고 씀 */}
          <Link to="/me" onClick={() => setOpen(false)} data-testid="menu-me" className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
            <UserRound aria-hidden="true" className="size-4 text-slate-400" /> 내 정보
          </Link>
          <Link to="/settings" onClick={() => setOpen(false)} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
            <Settings aria-hidden="true" className="size-4 text-slate-400" /> 설정
          </Link>
          <TutorialMenuItem onPick={() => setOpen(false)} />
          {/* D-184: 이 기기에서 로그인했던 다른 계정으로 바꾸기 · 로그아웃 */}
          <AccountSwitchItems tone="light" onPick={() => setOpen(false)} />
        </div>
      )}
    </div>
  )
}

/** D-558 사용자 메뉴 안 '보는 화면' — 대표 계정(팀장 화면 볼 권한이 있을 때)에만 */
function ViewAsMenuRow() {
  // D-683 팀장 보기가 없어도 대표면 [고객 화면] 이 있다
  if (!useHasViewChoices()) return null
  return (
    <div className="flex flex-col gap-1.5 border-b border-slate-100 px-3 py-2.5" data-testid="usermenu-viewas">
      <p className="t-meta break-keep text-slate-500">보는 화면 — 누르면 그 사람이 보는 화면으로(다시 로그인 없이 · 고객 화면은 고객사가 My MIRAE 에서 보는 그대로)</p>
      <ViewAsSwitch stacked />
    </div>
  )
}
