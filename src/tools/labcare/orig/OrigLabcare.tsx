/**
 * 원본 기업부설연구소 OS 화면 틀 (D-92).
 *
 * 연구소 모듈의 화면은 이제 원본(ccs-post-management)의 화면을 거의 그대로 쓴다 — 글자·배치·색까지.
 * 이 틀이 하는 일:
 *   1) 고객 운영 업체 목록과 모듈 기록을 한 번 읽어 원본 저장소(store)를 채운다
 *   2) D-91 에서 쌓은 연구소 기록(labInfo·projects·notes·surveys)이 있으면 원본 모양으로 한 번 옮긴다
 *   3) 목차의 화면 키 → 원본 화면 (고객사 상세·점검·리포트는 ?cid= 로 고른다)
 */

import { useEffect, useRef } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { listRows } from '../../../services/moduleData'
import { LoadFailed } from '../../../components/ui/LoadFailed'
import { useToolClient } from '../../shared/toolClientContext'
import { useModuleReady } from '../../shared/useModuleReady'
import { hydrateLabStore } from './store'
import { ymdLocal } from '../lib/deadlines'
import { addSetupTargetId, ensureLabClientFromOs, getClients } from './lib/storage'
import { setSession } from './lib/uiState'
import StatusBadge from './components/StatusBadge'
import { getLatestCheck } from './lib/storage'
import DashboardPage from './pages/dashboard'
import TasksPage from './pages/tasks'
import ClientsPage from './pages/clients'
import ClientDetailPage from './pages/clientDetail'
import ClientCheckPage from './pages/clientCheck'
import ClientReportPage from './pages/clientReport'
import AssessmentPage from './pages/assessment'
import SetupDocumentsPage from './pages/setupDocuments'
import OrgDiagramPage from './pages/orgDiagram'
import NotesPage from './pages/notes'
import ChangesPage from './pages/changes'
import ActivitySurveyPage from './pages/activitySurvey'
import InspectionPage from './pages/inspection'
import ReportsPage from './pages/reports'
import ResourcesPage from './pages/resources'
import SettingsPage from './pages/settings'

/** D-618 업체마다 기록을 쌓는 화면 — 업체로 열었는데 아직 연구소 업체가 아니면 조용히 올린다(등록 창 없음) */
const NEEDS_LAB_CLIENT = new Set(['clients', 'setup-docs', 'org-diagram', 'notes', 'changes', 'survey', 'check', 'inspection', 'reports'])

/** D-91 모듈 기록 → 원본 저장소 모양 */
async function legacyFromD91(workspaceId: string | null): Promise<Record<string, unknown>> {
  const [info, projects, notes, surveys] = await Promise.all([
    listRows(workspaceId, 'labcare', 'labInfo'),
    listRows(workspaceId, 'labcare', 'projects'),
    listRows(workspaceId, 'labcare', 'notes'),
    listRows(workspaceId, 'labcare', 'surveys'),
  ])
  const now = new Date().toISOString()
  const clients = info.map((r) => {
    const d = r.data as Record<string, unknown>
    const researchers = Array.isArray(d.researchers) ? (d.researchers as Array<{ dedicated?: boolean }>) : []
    return {
      id: r.clientId,
      name: '',
      industry: '',
      labType: d.labType === '연구개발전담부서' ? '연구개발전담부서' : '기업부설연구소',
      ceoName: '',
      address: '',
      certifiedDate: typeof d.certifiedDate === 'string' ? d.certifiedDate : '',
      researcherCount: researchers.filter((x) => x.dedicated !== false).length,
      labName: typeof d.labName === 'string' ? d.labName : '',
      consultant: '',
      labRegistrationNumber: typeof d.registrationNumber === 'string' ? d.registrationNumber : '',
      note: typeof d.memo === 'string' ? d.memo : '',
      createdAt: r.updatedAt || now,
      source: 'manual',
    }
  })
  const surveyByClient = new Map<string, { clientId: string; years: Record<string, string>; logs: { at: string; text: string }[] }>()
  for (const r of surveys) {
    const d = r.data as Record<string, unknown>
    const cur = surveyByClient.get(r.clientId) ?? { clientId: r.clientId, years: {}, logs: [] }
    const st = String(d.status ?? '')
    cur.years[String(d.year ?? '')] = /완료|제출함/.test(st) ? '제출 완료' : /요청/.test(st) ? '자료 요청 중' : '제출 전'
    if (typeof d.memo === 'string' && d.memo) cur.logs.push({ at: String(d.submittedAt || ymdLocal(new Date())).slice(0, 10), text: d.memo })
    surveyByClient.set(r.clientId, cur)
  }
  return {
    'pmsaas:clients:v1': clients,
    'pmsaas:projects:v1': projects.map((r) => ({ ...(r.data as Record<string, unknown>), id: r.id, clientId: r.clientId })),
    'pmsaas:notes:v1': notes.map((r) => ({ ...(r.data as Record<string, unknown>), id: r.id, clientId: r.clientId })),
    'pmsaas:survey:v1': [...surveyByClient.values()],
  }
}

/** 원본에는 따로 없던 '월간 점검' 목차 칸 — 고객사를 고르면 원본 점검 화면으로 */
function CheckPicker() {
  const clients = getClients()
  return (
    <div className="flex flex-col gap-4" data-testid="lab-check-picker">
      <div>
        <h1 className="t-page text-slate-900">월간 점검</h1>
        <p className="t-sub mt-1 text-slate-600">고객사를 고르면 8문항 월간 점검 → 위험도 화면이 열립니다.</p>
      </div>
      {clients.length === 0 ? (
        <p className="t-sub text-slate-500">
          연구소 고객사가 아직 없습니다. <Link to="/tools/labcare/clients" className="font-bold text-navy-700 underline">고객사 관리</Link> 에서 고객 관리 업체를 연구소 고객사로 추가하세요.
        </p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {clients.map((c) => (
            <li key={c.id}>
              <Link to={`/tools/labcare/check?cid=${c.id}`} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 hover:bg-slate-50">
                <span>
                  <b className="text-base text-slate-900">{c.name}</b>
                  <span className="ml-2 text-sm text-slate-500">{c.labType}</span>
                </span>
                <StatusBadge status={getLatestCheck(c.id)?.level ?? '미점검'} size="sm" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function OrigLabcare({ section }: { section: string }) {
  const { workspaceId, clientId: osFocus } = useToolClient()
  // D-1069 연구소 기록이나 업체 목록을 못 읽었으면 빈 화면 대신 [다시 불러오기]
  const { state, retry } = useModuleReady((list) => hydrateLabStore({ workspaceId, clients: list, legacy: () => legacyFromD91(workspaceId) }))
  const ready = state === 'ready'
  const [params] = useSearchParams()
  const cid = params.get('cid')
  const navigate = useNavigate()
  const focused = useRef<string | null>(null)

  // D-94 · D-618: 업체로 연 연구소(?client=) — 연구소 업체면 그 업체 화면으로. 한 번만
  // 아직 연구소 업체가 아니면 '고객사 추가' 창을 띄우지 않는다(예전에는 맞춤 추천에서 넘어오면 등록 창부터 떴다):
  //  - 한눈에 보기 · 설립 가능성 체크 · 세액공제는 등록 없이 그 업체 숫자로 그대로
  //  - 업체마다 기록을 쌓는 화면(업체 목록 · 설립서류 · 연구노트 …)은 그 자리에서 조용히 연구소 업체로 올린다
  useEffect(() => {
    if (!ready || !osFocus || cid || focused.current === osFocus) return
    focused.current = osFocus
    let registered = getClients().some((c) => c.id === osFocus)
    if (!registered && NEEDS_LAB_CLIENT.has(section)) {
      registered = ensureLabClientFromOs(osFocus) !== null
      // 설립서류 관리는 '관리 대상' 에도 올려 바로 그 업체 서류가 보이게
      if (registered && section === 'setup-docs') {
        addSetupTargetId(osFocus)
        setSession('setupdoc:active', `setup-${osFocus}`)
      }
    }
    const qs = new URLSearchParams(params)
    if (registered && (section === 'dashboard' || section === 'clients')) {
      qs.set('cid', osFocus)
      void navigate(`/tools/labcare/clients?${qs.toString()}`, { replace: true })
    } else if (registered && (section === 'check' || section === 'reports')) {
      qs.set('cid', osFocus)
      void navigate(`/tools/labcare/${section}?${qs.toString()}`, { replace: true })
    }
  }, [ready, osFocus, cid, section, params, navigate])

  if (state === 'failed') return <LoadFailed onRetry={retry} />
  if (!ready) return <p className="t-sub text-slate-400">연구소 기록을 읽는 중…</p>

  const key = `${section}:${cid ?? ''}`
  return (
    <div className="lab-orig @container" data-testid="lab-orig" data-section={section} key={key}>
      {section === 'dashboard' && <DashboardPage />}
      {section === 'tasks' && <TasksPage />}
      {section === 'clients' && (cid ? <ClientDetailPage /> : <ClientsPage />)}
      {section === 'assessment' && <AssessmentPage />}
      {section === 'setup-docs' && <SetupDocumentsPage />}
      {section === 'org-diagram' && <OrgDiagramPage />}
      {section === 'notes' && <NotesPage />}
      {section === 'changes' && <ChangesPage />}
      {section === 'survey' && <ActivitySurveyPage />}
      {section === 'check' && (cid ? <ClientCheckPage /> : <CheckPicker />)}
      {section === 'inspection' && <InspectionPage />}
      {section === 'reports' && (cid ? <ClientReportPage /> : <ReportsPage />)}
      {section === 'resources' && <ResourcesPage />}
      {section === 'settings' && <SettingsPage />}
    </div>
  )
}
