import { useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { Bell } from 'lucide-react'
import { useDismissable } from '../../lib/useDismissable'
import { useStoreVersion } from '../../lib/useStoreVersion'
import { WorkspaceScope } from '../workspace/WorkspaceScope'
import { todayLocalDate } from '../../lib/appClock'
import type { OpsAlert } from '../../types/clientOps'
import { useIsPilot } from '../../auth/osAccess'
import { useFeedbackInbox } from '../feedback/useFeedback'
import { useSupportInbox } from '../support/useSupport'
import { AuthContext } from '../../auth/authContext'
import type { AiNotice } from '../../services/aiAccess'
import { jobsSnapshot, markJobSeen, subscribeJobs, unseenFinished } from '../../services/jobs/jobBus'

/**
 * 헤더 알림 종 — 데모 상수가 아니라 실제 경고(마감·서류·수금)와 열린 고객 이벤트 수를 보여준다.
 */
function BellContent({ workspaceId }: { workspaceId: string | null }) {
  const { open, setOpen, containerRef } = useDismissable<HTMLDivElement>()
  const version = useStoreVersion()
  // D-162: Pilot 은 고객 플랫폼 상담신청을 쓰지 않는다 — 종에도 넣지 않는다
  const pilot = useIsPilot()
  const [alerts, setAlerts] = useState<OpsAlert[]>([])
  const [hellos, setHellos] = useState<{ count: number; first: string }>({ count: 0, first: '' })
  /** 종 목록에 보일 상담신청 한 줄 (누구 · 종류) — 읽을 때 한 번 만든다 */
  const [events, setEvents] = useState<{ id: string; text: string }[]>([])
  // D-222 창으로 돌아오면 다시 센다(다른 기기 · 홈페이지에서 새로 들어온 상담신청) — 메뉴 숫자와 같게, 15초에 한 번까지
  const [tick, setTick] = useState(0)
  const lastAt = useRef(0)
  // 못 읽은 것 · 아직 읽는 중인 것을 '없음' 이라고 하지 않는다 — 못 읽으면 앞서 센 것을 그대로 두고 못 읽었다고 말한다
  const [read, setRead] = useState<{ clients?: boolean; events?: boolean }>({})
  useEffect(() => {
    const back = () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastAt.current < 15_000) return
      setTick((t) => t + 1)
    }
    window.addEventListener('focus', back)
    document.addEventListener('visibilitychange', back)
    return () => {
      window.removeEventListener('focus', back)
      document.removeEventListener('visibilitychange', back)
    }
  }, [])

  useEffect(() => {
    let alive = true
    lastAt.current = Date.now()
    void (async () => {
      // D-112: 서비스는 종이 처음 셀 때 불러온다 — 첫 파일에서 뺀다
      try {
        const [{ listClients }, { buildAllAlerts }, { outboundNotices }] = await Promise.all([
          import('../../services/clientOpsService'),
          import('../../services/clientOpsAlerts'),
          import('../../services/outbound'),
        ])
        const clients = await listClients(workspaceId)
        if (alive) setAlerts(buildAllAlerts(clients, todayLocalDate()))
        // D-673 상담 신청 링크로 들어와 아직 첫 인사를 안 보낸 곳 — 오늘 [보낼 안내] 의 '첫 인사' 와 같은 목록
        const hello = outboundNotices(clients, todayLocalDate()).filter((n) => n.kind === 'hello')
        if (alive) {
          setHellos({ count: hello.length, first: hello[0]?.companyName ?? '' })
          setRead((r) => ({ ...r, clients: true }))
        }
      } catch {
        if (alive) setRead((r) => ({ ...r, clients: false }))
      }
      if (pilot) {
        if (alive) {
          setEvents([])
          setRead((r) => ({ ...r, events: true }))
        }
        return
      }
      try {
        const { EVENT_TYPE_LABEL, eventSummary, isOpenEvent, listEvents } = await import('../../services/customerBridgeService')
        const ev = await listEvents(workspaceId)
        // D-105: 예전에는 'customer request created' 처럼 영문 코드가 그대로 보였다 — 상담신청 화면과 같은 한글 이름으로
        if (alive) {
          setEvents(ev.filter(isOpenEvent).map((e) => ({ id: e.id, text: `${eventSummary(e).who} · ${EVENT_TYPE_LABEL[e.eventType] ?? '고객 활동'}` })))
          setRead((r) => ({ ...r, events: true }))
        }
      } catch {
        if (alive) setRead((r) => ({ ...r, events: false }))
      }
    })()
    return () => { alive = false }
  }, [workspaceId, version, pilot, tick])

  // D-635 승인을 기다리는 가입 신청(대표만 — 서버가 대표가 아니면 0 · 0029 전이면 0). 승인 · 거절하면 바로 다시 센다
  const [signupCount, setSignupCount] = useState(0)
  const [signupTick, setSignupTick] = useState(0)
  useEffect(() => {
    const bump = () => setSignupTick((t) => t + 1)
    window.addEventListener('signup-requests-changed', bump)
    return () => window.removeEventListener('signup-requests-changed', bump)
  }, [])
  useEffect(() => {
    if (pilot) {
      setSignupCount(0)
      return
    }
    let alive = true
    void import('../../services/signupApproval')
      .then(({ loadSignupRequestsCount }) => loadSignupRequestsCount())
      .then((n) => {
        if (alive) setSignupCount(n)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [pilot, tick, signupTick])

  // D-663 고객이 올리기 링크로 올리고 아직 칸에 안 넣은 서류 — 어느 화면에 있든 종에서 보이게(0031 전 · 로컬 모드는 0).
  // 서비스는 종이 셀 때 불러온다(앱 뼈대에 싣지 않는다 — D-112 와 같은 까닭)
  const [uploads, setUploads] = useState<{ clients: number; files: number; first: string }>({ clients: 0, files: 0, first: '' })
  const [uploadTick, setUploadTick] = useState(0)
  useEffect(() => {
    const bump = () => setUploadTick((t) => t + 1)
    window.addEventListener('axmvp:upload-link-changed', bump)
    return () => window.removeEventListener('axmvp:upload-link-changed', bump)
  }, [])
  useEffect(() => {
    let alive = true
    void import('../../services/uploadLink')
      .then(({ loadUploadInbox }) => loadUploadInbox(workspaceId))
      .then((m) => {
        if (!alive) return
        let files = 0
        for (const n of m.values()) files += n
        setUploads({ clients: m.size, files, first: m.keys().next().value ?? '' })
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [workspaceId, tick, uploadTick])

  // D-677 구독 고객 — AI 이용 기간이 곧 끝남 · 끝남 / 이번 달 양을 거의 다 씀 · 다 씀(설정 › 이번 달 AI 사용량과 같은 값 · 같은 글).
  // 진짜 팀장 등급 계정만 묻는다(대표 · 대표가 팀장 화면으로 볼 때는 요청 0). 내부 팀장 · 장부 전(0022)은 알릴 것이 없다.
  const auth = useContext(AuthContext)
  const aiUser = auth?.access === 'pilot' ? (auth.session?.user.id ?? null) : null
  const [aiNote, setAiNote] = useState<AiNotice | null>(null)
  const [aiTick, setAiTick] = useState(0)
  useEffect(() => {
    const bump = () => setAiTick((t) => t + 1)
    window.addEventListener('axmvp:ai-access-changed', bump)
    return () => window.removeEventListener('axmvp:ai-access-changed', bump)
  }, [])
  useEffect(() => {
    if (!aiUser) {
      setAiNote(null)
      return
    }
    let alive = true
    void import('../../services/aiAccess')
      .then(({ aiNotice, loadAiAccess }) => loadAiAccess(aiUser).then((a) => aiNotice(a)))
      .then((n) => {
        if (alive) setAiNote(n)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [aiUser, tick, aiTick])

  const critical = useMemo(() => alerts.filter((a) => a.severity === 'critical'), [alerts])
  // D-188: 팀장이 보낸 새 피드백 — 대표 종에도
  const { entries: feedback, unread: feedbackUnread } = useFeedbackInbox()
  const feedbackFrom = [...new Set((feedback ?? []).filter((e) => !e.readAt).map((e) => e.person))].join(' · ')
  // D-568: 고객 · 팀장이 보낸 문의와 그 화면에서 난 오류 — 대표 종에도
  const { entries: support, unread: supportUnread } = useSupportInbox()
  const supportNew = (support ?? []).filter((m) => !m.readAt)
  const supportText = [supportNew.some((m) => m.kind === 'question') ? `문의 ${supportNew.filter((m) => m.kind === 'question').length}건` : '', supportNew.some((m) => m.kind === 'error') ? `화면 오류 ${supportNew.filter((m) => m.kind === 'error').length}건` : ''].filter(Boolean).join(' · ')
  // D-766 끝난 작업 — 작업판에서 아직 안 본 '끝남 · 실패' 줄(새로 고쳐도 하루 남음) · 누르면 그 결과 화면
  const jobList = useSyncExternalStore(subscribeJobs, jobsSnapshot, jobsSnapshot)
  const finished = useMemo(() => unseenFinished(jobList), [jobList])
  // 종 숫자에는 '지금 멈춘 것'(기간 끝 · 다 씀)만 센다 — 곧 끝남 · 80% 는 줄로만 보인다(달마다 숫자가 떠 있지 않게)
  const count = critical.length + events.length + feedbackUnread + supportUnread + signupCount + (uploads.files > 0 ? 1 : 0) + (hellos.count > 0 ? 1 : 0) + (aiNote?.tone === 'danger' ? 1 : 0) + finished.length
  const missed = read.clients === false || read.events === false
  const reading = !missed && (read.clients === undefined || read.events === undefined)
  // 종을 열 때도 새로 센다 — 창을 켜 둔 채 그 사이 들어온 서류 · 상담 신청이 '없음' 으로 보이지 않게
  const again = () => {
    lastAt.current = Date.now()
    setTick((t) => t + 1)
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label={count > 0 ? `챙길 것 ${count}건` : missed ? '챙길 것을 확인하지 못했어요' : reading ? '챙길 것 확인하는 중' : '챙길 것 없음'}
        aria-expanded={open}
        data-guide={open ? undefined : 'fn-bell'}
        onClick={() => {
          if (!open && Date.now() - lastAt.current > 5_000) again()
          setOpen((v) => !v)
        }}
        className="relative flex size-10 cursor-pointer items-center justify-center rounded-(--radius-control) text-slate-500 hover:bg-slate-100 hover:text-slate-700"
      >
        <Bell aria-hidden="true" className="size-5" />
        {count > 0 && (
          <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger-500 px-1 text-[0.875rem] font-semibold text-white">
            {count > 99 ? '99+' : count}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute top-full right-0 z-30 mt-1.5 w-80 max-w-[calc(100vw-2rem)] rounded-(--radius-card) border border-slate-200 bg-white shadow-(--shadow-overlay)">
          <p className="border-b border-slate-100 px-4 py-3 text-sm font-semibold text-slate-900">지금 챙길 것</p>
          {missed && (
            <p className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-2 text-[0.875rem] text-slate-600" data-testid="bell-missed">
              지금은 다 확인하지 못했어요
              <button type="button" className="tap min-h-10 shrink-0 px-2 font-semibold text-brand-700" onClick={again}>다시 보기</button>
            </p>
          )}
          {count === 0 && !aiNote ? (
            !missed && <p className="px-4 py-4 text-[0.875rem] text-slate-500">{reading ? '확인하는 중이에요' : pilot ? '급한 경고가 없습니다.' : '급한 경고와 새 상담신청이 없습니다.'}</p>
          ) : (
            <ul className="max-h-80 overflow-y-auto">
              {finished.slice(0, 3).map((j) => (
                <li key={j.id} className="border-b border-slate-50">
                  <Link
                    to={j.path ?? '/'}
                    onClick={() => {
                      markJobSeen(j.id)
                      setOpen(false)
                    }}
                    data-testid="bell-job"
                    data-state={j.state}
                    className="block px-4 py-2.5 hover:bg-slate-50"
                  >
                    <span className={`block text-[0.875rem] font-semibold ${j.state === 'failed' ? 'text-danger-700' : 'text-success-700'}`}>{j.state === 'failed' ? '못 끝낸 작업' : '끝난 작업'}</span>
                    <span className="block truncate text-[0.875rem] text-slate-700">
                      {j.label} — {j.detail}
                    </span>
                  </Link>
                </li>
              ))}
              {finished.length > 3 && <li className="border-b border-slate-50 px-4 py-2 text-[0.875rem] text-slate-500" data-testid="bell-job-more">끝난 작업 {finished.length - 3}개 더 — 화면 아래 작업판에서</li>}
              {aiNote && (
                <li className="border-b border-slate-50">
                  <Link to="/settings?focus=usage" onClick={() => setOpen(false)} data-testid="bell-ai" data-key={aiNote.key} className="block px-4 py-2.5 hover:bg-slate-50">
                    <span className={`block text-[0.875rem] font-semibold ${aiNote.tone === 'danger' ? 'text-danger-700' : 'text-brand-700'}`}>{aiNote.title}</span>
                    <span className="block truncate text-[0.875rem] text-slate-700">{aiNote.detail}</span>
                  </Link>
                </li>
              )}
              {signupCount > 0 && (
                <li className="border-b border-slate-50">
                  <Link to="/settings?tab=workspace&focus=signup" onClick={() => setOpen(false)} data-testid="bell-signup" className="block px-4 py-2.5 hover:bg-slate-50">
                    <span className="block text-[0.875rem] font-semibold text-brand-700">가입 신청</span>
                    <span className="block truncate text-[0.875rem] text-slate-700">승인을 기다리는 사람 {signupCount}명</span>
                  </Link>
                </li>
              )}
              {hellos.count > 0 && (
                <li className="border-b border-slate-50">
                  <Link to="/?notices=1" onClick={() => setOpen(false)} data-testid="bell-hello" className="block px-4 py-2.5 hover:bg-slate-50">
                    <span className="block text-[0.875rem] font-semibold text-brand-700">새 상담 신청</span>
                    <span className="block truncate text-[0.875rem] text-slate-700">
                      {hellos.count === 1 && hellos.first ? `${hellos.first} · ` : `${hellos.count}건 · `}첫 인사 보내기
                    </span>
                  </Link>
                </li>
              )}
              {uploads.files > 0 && (
                <li className="border-b border-slate-50">
                  <Link
                    to={uploads.clients === 1 && uploads.first ? `/ops/clients/${uploads.first}?tab=docs&inbox=1` : '/'}
                    onClick={() => setOpen(false)}
                    data-testid="bell-uploads"
                    className="block px-4 py-2.5 hover:bg-slate-50"
                  >
                    <span className="block text-[0.875rem] font-semibold text-brand-700">고객이 올린 서류</span>
                    <span className="block truncate text-[0.875rem] text-slate-700">
                      {uploads.clients > 1 ? `${uploads.clients}곳 · ` : ''}
                      {uploads.files}개 — 칸에 넣기
                    </span>
                  </Link>
                </li>
              )}
              {feedbackUnread > 0 && (
                <li className="border-b border-slate-50">
                  <Link to="/feedback/inbox" onClick={() => setOpen(false)} data-testid="bell-feedback" className="block px-4 py-2.5 hover:bg-slate-50">
                    <span className="block text-[0.875rem] font-semibold text-amber-700">받은 피드백</span>
                    <span className="block truncate text-[0.875rem] text-slate-700">
                      {feedbackFrom || '팀장님'} — 새 피드백 {feedbackUnread}건
                    </span>
                  </Link>
                </li>
              )}
              {supportUnread > 0 && (
                <li className="border-b border-slate-50">
                  <Link to="/feedback/inbox?tab=support" onClick={() => setOpen(false)} data-testid="bell-support" className="block px-4 py-2.5 hover:bg-slate-50">
                    <span className="block text-[0.875rem] font-semibold text-brand-700">받은 문의 · 오류</span>
                    <span className="block truncate text-[0.875rem] text-slate-700">새로 온 {supportText}</span>
                  </Link>
                </li>
              )}
              {events.slice(0, 4).map((e) => (
                <li key={e.id} className="border-b border-slate-50">
                  <Link to="/ops/inbox" onClick={() => setOpen(false)} className="block px-4 py-2.5 hover:bg-slate-50">
                    <span className="block text-[0.875rem] font-semibold text-slate-700">상담신청</span>
                    <span className="block truncate text-[0.875rem] text-slate-700">
                      {e.text}
                    </span>
                  </Link>
                </li>
              ))}
              {critical.slice(0, 6).map((a) => (
                <li key={a.id} className="border-b border-slate-50">
                  <Link to={`/ops/clients/${a.clientId}`} onClick={() => setOpen(false)} className="block px-4 py-2.5 hover:bg-slate-50">
                    <span className="block text-[0.875rem] font-semibold text-danger-700">{a.clientName}</span>
                    <span className="block truncate text-[0.875rem] text-slate-700">{a.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Link to="/" onClick={() => setOpen(false)} className="block border-t border-slate-100 px-4 py-2.5 text-[0.875rem] font-medium text-brand-700 hover:bg-slate-50">
            오늘 화면에서 모두 보기
          </Link>
        </div>
      )}
    </div>
  )
}

export function SignalBell() {
  return <WorkspaceScope>{(ctx) => <BellContent key={ctx.workspaceId ?? ''} workspaceId={ctx.workspaceId} />}</WorkspaceScope>
}
