/**
 * 도구를 "어느 업체 일로" 여는 길 (D-89).
 *
 * 업체 상세에서 도구를 누르면 주소에 `?client=<업체 id>` 가 붙는다. 그러면
 *   - 도구 화면 맨 위에 "○○(주) 일로 열었습니다 — 업체로 돌아가기" 띠가 뜨고,
 *   - 결과를 붙일 때 업체를 다시 고르지 않는다(한 번 눌러 그 업체로 간다).
 *
 * 업체 목록은 이 틀에서 **한 번만** 읽어 붙이기 단추와 나눠 쓴다.
 * 로컬 모드에는 AuthProvider 가 없으므로 다른 화면과 같이 데이터 모드로 갈라 부른다.
 */

import { lastClientTab, rememberClientNames } from '../../lib/crumbStore'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Building2 } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { getDataModeConfig } from '../../data/dataMode'
import { listClients } from '../../services/clientOpsService'
import type { ClientOpsRecord } from '../../types/clientOps'
import { setToolWorkspace } from './toolStorage'
import { ClientsMissed } from './ClientsMissed'
import { ToolClientPicker } from './ToolClientPicker'
import { pickerOn } from './toolClientPick'

export interface ToolClientValue {
  /** 주소에 실린 업체 id (없으면 null) */
  clientId: string | null
  /** 그 업체 이름 (아직 못 읽었으면 빈 글자) */
  clientName: string
  /** 그 업체 기록 전체 — 도구가 아는 것을 미리 채울 때 쓴다 (D-90) */
  clientRecord: ClientOpsRecord | null
  workspaceId: string | null
  /** 업체 목록을 한 번만 읽어 돌려준다 (붙이기 시트와 공유). 못 읽으면 빈 목록 + missed */
  loadClients: () => Promise<ClientOpsRecord[]>
  /** D-1069 못 읽으면 던진다 — '같은 업체가 있는지' 보고 새로 만드는 길은 이것으로(빈 목록을 보고 같은 업체를 또 만들지 않게) */
  readClients: () => Promise<ClientOpsRecord[]>
  /** D-1069 업체 목록을 아직 못 읽었다 — '업체가 없어요' 대신 [다시 불러오기] */
  missed: boolean
  /** D-1069 다시 읽기 — 목록을 쓰는 곳이 저절로 다시 부른다 */
  retryClients: () => void
  /**
   * D-130: 저장한 업체 기록을 읽어 둔 목록에도 넣는다 — 안 넣으면 같은 화면의 다른 단추(결과 붙이기)가
   * 예전 기록 위에 저장해 방금 저장한 것(주주명부 · 절세 현황)을 지운다.
   */
  replaceClient: (record: ClientOpsRecord) => void
}

/**
 * 틀 밖에서 쓰였을 때의 기본값. 로컬 모드는 작업실이 없으므로 이대로도 목록이 읽힌다.
 * (클라우드 모드에서는 작업실 id 가 없어 실패하고 빈 목록이 된다 — 그래서 도구 라우트는 전부 틀로 감싼다.)
 */
const EMPTY: ToolClientValue = {
  clientId: null,
  clientName: '',
  clientRecord: null,
  workspaceId: null,
  loadClients: () => listClients(null).catch(() => [] as ClientOpsRecord[]),
  readClients: () => listClients(null),
  missed: false,
  retryClients: () => {},
  replaceClient: () => {},
}

/**
 * D-1069 업체 목록 한 벌 — 틀 둘이 같이 쓴다. 한 번 읽어 나눠 쓰고, 못 읽은 것은 기억하지 않는다(D-1022).
 * 못 읽으면 missed · 인터넷이 돌아오거나 [다시 불러오기] 를 누르면 부르는 함수가 새것이 되어 쓰는 곳이 저절로 다시 읽는다.
 */
function useClientList(workspaceId: string | null) {
  const cache = useRef<Promise<ClientOpsRecord[]> | null>(null)
  const [missed, setMissed] = useState(false)
  const missedRef = useRef(false)
  const [round, setRound] = useState(0)
  /** 몇 번째 읽기인지 — 늦게 돌아온 예전 읽기가 새 읽기의 결과를 지우지 않게 */
  const turn = useRef(0)

  /**
   * 작업실이 바뀌면 읽어 둔 목록을 버린다 — 부르는 그 자리에서 견준다.
   * (자식의 효과가 부모보다 먼저 돈다 — 효과에서 버리면 첫 읽기를 버리게 되고, 못 읽은 것도 잊는다.)
   */
  const cacheOf = useRef<string | null>(workspaceId)
  useEffect(() => {
    if (missedRef.current && cacheOf.current !== workspaceId) {
      missedRef.current = false
      setMissed(false)
    }
  }, [workspaceId])

  const readClients = useCallback(() => {
    void round
    if (cacheOf.current !== workspaceId) {
      cacheOf.current = workspaceId
      turn.current += 1
      cache.current = null
      if (missedRef.current) {
        missedRef.current = false
        setMissed(false)
      }
    }
    if (!cache.current) {
      turn.current += 1
      const mine = turn.current
      cache.current = listClients(workspaceId).then(
        (list) => {
          // 못 읽었다가 읽혔으면 부르는 함수를 새것으로 — 빈 목록을 받아 둔 다른 칸들도 읽어 둔 목록으로 다시 그린다
          if (turn.current === mine && missedRef.current) {
            missedRef.current = false
            setMissed(false)
            setRound((n) => n + 1)
          }
          return list
        },
        (cause: unknown) => {
          if (turn.current === mine) {
            cache.current = null
            missedRef.current = true
            setMissed(true)
          }
          throw cause
        },
      )
    }
    return cache.current
  }, [workspaceId, round])

  const loadClients = useCallback(() => readClients().catch(() => [] as ClientOpsRecord[]), [readClients])

  const retryClients = useCallback(() => {
    turn.current += 1
    cache.current = null
    setRound((n) => n + 1)
  }, [])

  useEffect(() => {
    if (!missed) return
    window.addEventListener('online', retryClients)
    return () => window.removeEventListener('online', retryClients)
  }, [missed, retryClients])

  /** 읽어 둔 목록에 저장한 기록을 넣는다 — 아직 읽은 것이 없으면 그대로 둔다(다음에 부를 때 그 기록까지 새로 읽는다) */
  const keepClient = useCallback((record: ClientOpsRecord) => {
    const prev = cache.current
    if (!prev) return
    const next = prev.then((list) => (list.some((c) => c.id === record.id) ? list.map((c) => (c.id === record.id ? record : c)) : [...list, record]))
    next.catch(() => undefined)
    cache.current = next
  }, [])

  return { missed, readClients, loadClients, retryClients, keepClient }
}

const ToolClientCtx = createContext<ToolClientValue>(EMPTY)

export function useToolClient(): ToolClientValue {
  return useContext(ToolClientCtx)
}

/** 도구 화면을 감싸는 틀 — 모든 `/tools/*` 라우트가 이것으로 감긴다 */
/** bare — 띠(이 업체 일로 · 업체 고르기) 없이 값만 내준다(D-628 오른쪽 판의 지원사업 대화창) */
export function ToolClientFrame({ children, bare = false }: { children: ReactNode; bare?: boolean }) {
  return getDataModeConfig().mode === 'supabase' ? (
    <CloudFrame bare={bare}>{children}</CloudFrame>
  ) : (
    <FrameInner workspaceId={null} bare={bare}>
      {children}
    </FrameInner>
  )
}

function CloudFrame({ children, bare }: { children: ReactNode; bare: boolean }) {
  const { currentWorkspaceId } = useAuth()
  // D-165: 업체 없이 쓰는 도구 칸은 작업공간마다 따로 — 작업공간이 바뀌면 도구 화면을 새로 그린다(앞 작업공간 입력이 남지 않게)
  setToolWorkspace(currentWorkspaceId)
  return (
    <FrameInner key={currentWorkspaceId ?? 'none'} workspaceId={currentWorkspaceId} bare={bare}>
      {children}
    </FrameInner>
  )
}

function FrameInner({ workspaceId, children, bare }: { workspaceId: string | null; children: ReactNode; bare: boolean }) {
  const [params] = useSearchParams()
  const clientId = params.get('client')
  // D-354 업체 고르기 — 업체 숫자로 채우는 모듈(세금 계산기 · 창업감면 · 고용지원금 · 연구소 · 정책자금 · 크레탑)만
  const loc = useLocation()
  // D-628 가운데는 늘 작업 화면 — '어느 업체 일인가요?' 띠도 늘 그 화면 것(대화창은 오른쪽 판에서 따로 회사를 고른다)
  const picker = pickerOn(loc.pathname)
  const [client, setClient] = useState<ClientOpsRecord | null>(null)
  const { missed, readClients, loadClients, retryClients, keepClient } = useClientList(workspaceId)

  useEffect(() => {
    if (!clientId) {
      setClient(null)
      return
    }
    let alive = true
    void loadClients().then((list) => {
      if (!alive) return
      setClient(list.find((c) => c.id === clientId) ?? null)
    })
    return () => {
      alive = false
    }
  }, [clientId, loadClients])

  const replaceClient = useCallback(
    (record: ClientOpsRecord) => {
      keepClient(record)
      if (record.id === clientId) setClient(record)
    },
    [clientId, keepClient],
  )

  const clientName = client?.companyName ?? ''
  // D-235 경로 줄 — 업체 이름 기억 · 돌아가기는 업체 화면에서 보던 탭으로(맞춤 추천에서 왔으면 맞춤 추천)
  useEffect(() => {
    if (clientId && clientName) rememberClientNames([{ id: clientId, companyName: clientName }])
  }, [clientId, clientName])
  const last = clientId ? lastClientTab() : null
  const backTab = last && last.clientId === clientId && last.tab && last.tab !== 'overview' ? `?tab=${encodeURIComponent(last.tab)}` : ''
  const value = useMemo<ToolClientValue>(
    () => ({ clientId, clientName, clientRecord: client, workspaceId, loadClients, readClients, missed, retryClients, replaceClient }),
    [clientId, clientName, client, workspaceId, loadClients, readClients, missed, retryClients, replaceClient],
  )

  // 업체를 물고 온 때만 띠를 얹는다. D-354 업체 숫자로 채우는 모듈은 업체 없이 열면 '어느 업체 일인가요? [업체 고르기]' 한 줄.
  if (bare) return <ToolClientCtx.Provider value={value}>{children}</ToolClientCtx.Provider>
  return (
    <ToolClientCtx.Provider value={value}>
      {clientId ? (
        <div className="flex flex-col gap-4">
          <div
            data-testid="tool-client-banner"
            className="no-print flex items-center gap-x-3 gap-y-1 rounded-(--radius-panel) border border-slate-200 bg-white px-3 py-2 sm:flex-wrap"
          >
            {/* D-98: 휴대폰에서는 한 줄로 — 전에는 아이콘 한 줄 · 글 두 줄 · 돌아가기 한 줄로 모든 모듈 화면 위를 약 110px 차지했다 */}
            <Building2 aria-hidden="true" className="size-4 shrink-0 text-brand-600" />
            {/* D-166: 업체 이름이 길면(띄어쓰기 없는 긴 이름) 말줄임 — 전에는 '← 업체로' 와 겹쳤다 */}
            <span className="t-sub min-w-0 flex-1 truncate text-slate-700 sm:flex-none sm:whitespace-normal">
              <b className="font-bold text-slate-900">{clientName || '이 업체'}</b> 일로 열었습니다.
              {/* D-235: 예전 '결과는 이 업체 기록으로 갑니다' 는 사실과 달랐다 — [기록에 붙이기] 를 눌러야 남는다 */}
              <span className="max-sm:hidden"> 결과는 [기록에 붙이기] 를 누르면 이 업체에 남습니다.</span>
            </span>
            {picker && (
              <span className="ml-auto shrink-0">
                <ToolClientPicker clientId={clientId} loadClients={loadClients} mode="switch" />
              </span>
            )}
            <Link
              to={`/ops/clients/${clientId}${backTab}`}
              className={`tap t-sub inline-flex shrink-0 items-center gap-1 font-medium text-brand-700 hover:underline ${picker ? '' : 'ml-auto'}`}
            >
              <ArrowLeft aria-hidden="true" className="size-4" /> 업체로<span className="max-sm:sr-only"> 돌아가기</span>
            </Link>
          </div>
          {/* D-1069 이 업체 기록을 못 읽었으면 — 업체 숫자 대신 예시 값이 보이고 있다는 것을 먼저 알린다 */}
          {missed && !client && <ClientsMissed />}
          {children}
        </div>
      ) : picker ? (
        <div className="flex flex-col gap-4">
          <ToolClientPicker clientId={null} loadClients={loadClients} mode="bar" />
          {children}
        </div>
      ) : (
        children
      )}
    </ToolClientCtx.Provider>
  )
}

/**
 * D-121: 도구 라우트 밖(영업 관리 › 미팅 준비 등)에서 도구 부품을 '이 업체 일로' 쓸 때.
 * 주소(?client=)가 아니라 넘겨준 업체 기록으로 틀을 세운다. 띠는 얹지 않는다(바깥 화면이 이미 업체를 보여 준다).
 */
export function ToolClientScope({ workspaceId, client, children }: { workspaceId: string | null; client: ClientOpsRecord | null; children: ReactNode }) {
  const { missed, readClients, loadClients, retryClients, keepClient } = useClientList(workspaceId)
  const value = useMemo<ToolClientValue>(
    () => ({ clientId: client?.id ?? null, clientName: client?.companyName ?? '', clientRecord: client, workspaceId, loadClients, readClients, missed, retryClients, replaceClient: keepClient }),
    [client, workspaceId, loadClients, readClients, missed, retryClients, keepClient],
  )
  return <ToolClientCtx.Provider value={value}>{children}</ToolClientCtx.Provider>
}
