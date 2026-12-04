/**
 * D-712 가운데 화면 AI 일을 기록한다(그림 없음 · AppShell 에 하나).
 *   1. 그 화면의 대화 기록(오른쪽 판의 [지난 대화] · 이어 묻기 '앞선 대화')에 한 턴 — 판이 닫혀 있었어도 다음에 열면 보인다
 *   2. 'AI 한 일'(모든 기기 · 업체 꼬리표) — AI 비서가 알고 이어서 답한다
 * D-728 업체 화면 오른쪽 판(AI 도우미) 답도 2 에(업체 꼬리표가 있을 때만 · 자유 대화는 빼고).
 * 대표가 팀장 화면으로 볼 때는 적지 않는다(팀장 작업공간에 섞이지 않게) · 구독 고객 계정은 1 만(AI 비서가 없다).
 * 무거운 부품(기록 · 단추 이름표)은 신호가 왔을 때만 불러온다 — 앱 뼈대를 키우지 않게.
 */
import { useContext, useEffect, useRef } from 'react'
import { AuthContext } from '../../auth/authContext'
import { useViewingPilot } from '../../auth/osAccess'
import { ACTIVITY_EVENT, HISTORY_EVENT, SCREEN_PREFIX, onPanelAi, onScreenAi } from '../../services/aiAssist/screenBus'

export function ScreenAiRecorder() {
  const auth = useContext(AuthContext)
  const viewing = useViewingPilot() !== null
  const ref = useRef({ ws: auth?.currentWorkspaceId ?? null, owner: auth?.session?.user.id ?? 'local', viewing })
  ref.current = { ws: auth?.currentWorkspaceId ?? null, owner: auth?.session?.user.id ?? 'local', viewing }

  useEffect(
    () =>
      onScreenAi((e) => {
        if (e.phase !== 'done') return
        const { ws, owner, viewing: v } = ref.current
        if (v) return
        void (async () => {
          try {
            const [{ presetsFor }, store, { activityFromRun, recordActivity }, { isCustomerAudience }] = await Promise.all([
              import('../../services/aiAssist/presets'),
              import('../../services/aiAssist/store'),
              import('../../services/assistant/activity'),
              import('../../config/customerAudience'),
            ])
            const label = presetsFor([e.assistId])[0]?.label ?? e.assistId
            // 1. 그 화면 대화 기록 — 묻는 사이 계정이 바뀌었으면 넣지 않는다
            const hist = { scope: e.page, assistId: e.assistId, label: `${SCREEN_PREFIX}${label}`, ask: '', hash: '', run: e.run, links: {}, ids: {} }
            const kept = store.pushHistoryIfOwner(hist, store.currentOwner())
            window.dispatchEvent(new CustomEvent(HISTORY_EVENT, { detail: { scope: e.page } }))
            // D-743 다른 기기의 오른쪽 판에도 '가운데 화면에서' 한 턴으로(로그인한 본인 · 클라우드일 때만)
            if (kept && owner !== 'local') {
              try {
                const sync = await import('../../services/aiAssist/panelSync')
                await sync.uploadPanelEntry(ws, owner, hist)
              } catch {
                // 못 올리면 다음에 오른쪽 판을 열 때 올린다
              }
            }
            // 2. AI 한 일(대표 · 내부 팀장)
            if (isCustomerAudience()) return
            await recordActivity(ws, owner, activityFromRun(e.run, { page: e.page, assistId: e.assistId, label, path: e.path, at: e.at, ...(e.clientId ? { clientId: e.clientId } : {}) }))
            window.dispatchEvent(new CustomEvent(ACTIVITY_EVENT))
          } catch {
            // 기록을 못 해도 그 화면의 AI 답은 그대로
          }
        })()
      }),
    [],
  )

  // D-728 업체 화면 오른쪽 판(AI 도우미)의 답 — 'AI 한 일'(모든 기기 · 업체 꼬리표)에만. 판의 대화 기록은 판이 직접 넣는다.
  useEffect(
    () =>
      onPanelAi((e) => {
        const { ws, owner, viewing: v } = ref.current
        if (v) return
        void (async () => {
          try {
            const [{ panelActivity, recordActivity }, { isCustomerAudience }] = await Promise.all([import('../../services/assistant/activity'), import('../../config/customerAudience')])
            if (isCustomerAudience()) return
            const entry = panelActivity(e)
            if (!entry) return
            await recordActivity(ws, owner, entry)
            window.dispatchEvent(new CustomEvent(ACTIVITY_EVENT))
          } catch {
            // 기록을 못 해도 판의 답은 그대로
          }
        })()
      }),
    [],
  )
  return null
}
