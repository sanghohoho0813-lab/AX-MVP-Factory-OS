/**
 * supabase 모드 설정 화면 (세션·워크스페이스 사용). lazy 로 로드되어 local entry 에 영향 없음.
 */

import { useIsPilot, useViewingPilot } from '../../auth/osAccess'
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../components/ui/PageHeader'
import { Panel } from '../../components/ui/Panel'
import { HelpNote } from '../../components/ui/HelpNote'
import { Button } from '../../components/ui/Button'
import { ConfirmModal } from '../../components/ui/ConfirmModal'
import { useToast } from '../../components/ui/toastContext'
import { CloudSaveStatus } from '../../components/cloud/CloudSaveStatus'
import { notifyStoreChanged } from '../../storage/localStore'
import { downloadLocalBackup, clearLocalDomainData } from '../../services/dataImport/localBackup'
import { exportWorkspace } from '../../services/workspaceExport'
import { BackupScopeNote } from '../../components/data/BackupScopeNote'
import { todayLocalDate } from '../../lib/appClock'
import { Download, FileArchive } from 'lucide-react'
import { buildOriginalsZip, originalsDoneLine, originalsZipName } from '../../services/docOriginals'
import { fetchDocumentBytes, listClients, saveBytesAs } from '../../services/clientOpsService'
import { useAuth } from '../../auth/AuthProvider'
import { WorkspaceMembersPanel } from '../../components/data/WorkspaceMembersPanel'
import { OverwrittenPanel } from '../../components/data/OverwrittenPanel'
import { ImportWizard } from '../../components/data/ImportWizard'
import { useCurrentUser } from '../../components/layout/useCurrentUser'
import { TabNav, SettingRow, AppearancePanel, TextScalePanel, ModuleStartPanel, FeatureVisibilityPanel, SystemPanel, type TabKey } from './parts'
import { SupabaseHealthPanel } from './SupabaseHealthPanel'
import { GrowthStatusPanel } from './GrowthStatusPanel'
import { GrowthCenterEntry } from './GrowthCenterEntry'
import { updateMyName, updatePassword } from '../../auth/authService'
import { AccountViewPanel, AccountViewRow } from './AccountViewPanel'
import { BrandSettingsPanel } from './BrandSettingsPanel'
import { AiUsagePanel } from './AiUsagePanel'
import { BillingPanel } from './BillingPanel'
import { TrialSurveyLine } from '../billing/TrialSurveyLine'
import { BillingAdminPanel } from './BillingAdminPanel'
import { AccountSwitchItems } from '../../components/layout/AccountSwitch'
import { FeedbackNavButton } from '../../components/feedback/FeedbackNavButton'
import { useCustomerAudience } from '../../config/customerAudience'
import { useSupportState } from '../../components/support/useSupport'
import { setModelPickShown, useModelPickShown } from '../../lib/modelPickPref'
import { ViewConsentPanel } from '../../components/layout/ViewConsent'
import { SelfSignupPanel } from './SelfSignupPanel'
import { SignupRequestsPanel } from './SignupRequestsPanel'

/** D-163: 이름 · 직함 고치기 — 사이드바 · 머리줄 · 고객에게 가는 글 서명이 같이 바뀐다(대표 · Pilot 같은 화면) */
function NameEditor() {
  const { session } = useAuth()
  const me = useCurrentUser()
  const { showToast } = useToast()
  const meta = (session?.user.user_metadata ?? {}) as Record<string, unknown>
  const [name, setName] = useState(typeof meta.display_name === 'string' ? meta.display_name : me.name === '사용자' ? '' : me.name)
  const [title, setTitle] = useState(typeof meta.title === 'string' ? meta.title : me.title)
  const [saving, setSaving] = useState(false)
  // D-164: 대표가 팀장 화면을 보는 중 — 여기서 저장하면 대표 계정 이름이 바뀐다. 팀장 이름은 팀장 계정에서.
  const viewing = useViewingPilot()
  if (viewing) {
    return (
      <p className="t-sub border-b border-slate-50 py-3 text-slate-600" data-testid="name-editor-viewing">
        지금은 팀장님 화면을 보는 중입니다. 이름 · 직함은 팀장님 계정으로 들어가서 바꿉니다(여기서 바꾸면 대표님 계정 이름이 바뀝니다).
      </p>
    )
  }
  const save = async () => {
    if (!name.trim()) return showToast('이름을 적어 주세요.')
    setSaving(true)
    const r = await updateMyName(name, title)
    setSaving(false)
    showToast(r.ok ? '이름을 바꿨습니다.' : (r.errorMessage ?? '저장하지 못했습니다.'))
  }
  const input = 'mt-1 w-full rounded-(--radius-control) border border-slate-300 px-3 py-2.5 text-[1rem]'
  return (
    <div className="flex flex-wrap items-end gap-3 border-b border-slate-50 py-3" data-testid="name-editor">
      <label className="min-w-[10rem] flex-1 text-[0.875rem] text-slate-500">
        이름
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 홍길동" className={input} data-testid="name-input" />
      </label>
      <label className="w-32 text-[0.875rem] text-slate-500">
        직함
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="예: 팀장" className={input} data-testid="title-input" />
      </label>
      <Button variant="primary" onClick={() => void save()} disabled={saving} data-testid="name-save">
        {saving ? '저장 중…' : '이름 저장'}
      </Button>
    </div>
  )
}

/**
 * D-819 비밀번호 바꾸기 — 로그인한 채로 바꾼다(예전에는 로그아웃해서 '비밀번호를 잊으셨나요' 로 메일을 받아야만 했다).
 * 평소에는 한 줄(비밀번호 · [바꾸기]) — 누르면 새 비밀번호 두 칸. 규칙은 재설정 화면과 같다(6자 이상 · 두 칸이 같게).
 * 대표가 팀장 화면을 보는 중에는 그리지 않는다(여기서 바꾸면 대표 계정 비밀번호가 바뀐다).
 */
function PasswordEditor({ open: openFirst = false }: { open?: boolean }) {
  const { showToast } = useToast()
  const viewing = useViewingPilot()
  const [open, setOpen] = useState(openFirst)
  const [pw, setPw] = useState('')
  const [again, setAgain] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const box = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (openFirst) {
      setOpen(true)
      box.current?.scrollIntoView({ block: 'center' })
    }
  }, [openFirst])
  if (viewing) return null
  const save = async () => {
    if (pw.length < 6) return setError('비밀번호는 6자 이상으로 적어 주세요.')
    if (pw !== again) return setError('두 칸이 서로 달라요 — 같은 비밀번호를 두 번 적어 주세요.')
    setError('')
    setSaving(true)
    const r = await updatePassword(pw)
    setSaving(false)
    if (!r.ok) return setError(r.errorMessage ?? '바꾸지 못했어요 — 잠시 뒤 다시 해 주세요.')
    setPw('')
    setAgain('')
    setOpen(false)
    showToast('비밀번호를 바꿨어요 — 다음 로그인부터 새 비밀번호를 쓰세요.')
  }
  const input = 'mt-1 w-full rounded-(--radius-control) border border-slate-300 px-3 py-2.5 text-[1rem]'
  return (
    <div ref={box} className="flex flex-col gap-3 border-b border-slate-50 py-2.5 last:border-0" data-testid="password-editor" data-open={open ? '1' : '0'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[0.875rem] text-slate-500">비밀번호</span>
        <button type="button" onClick={() => { setOpen((v) => !v); setError('') }} aria-expanded={open} className="tap inline-flex min-h-10 items-center rounded-full px-3 text-[0.875rem] font-semibold text-brand-700 hover:bg-slate-100" data-testid="password-toggle">
          {open ? '닫기' : '바꾸기'}
        </button>
      </div>
      {open && (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <label className="min-w-[10rem] flex-1 text-[0.875rem] text-slate-500">
            새 비밀번호
            <input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="6자 이상" className={input} data-testid="password-new" />
          </label>
          <label className="min-w-[10rem] flex-1 text-[0.875rem] text-slate-500">
            한 번 더
            <input type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} placeholder="같은 비밀번호" className={input} data-testid="password-again" />
          </label>
          <Button variant="primary" type="submit" disabled={saving || !pw || !again} data-testid="password-save">
            {saving ? '바꾸는 중…' : '바꾸기'}
          </Button>
          {error && (
            <p className="t-sub w-full text-danger-700" role="alert" data-testid="password-error">
              {error}
            </p>
          )}
        </form>
      )}
    </div>
  )
}

/**
 * 작업공간 자료 내려받기 — 대표 설정 › 데이터 와 팀장 · 구독 고객 설정이 같은 칸을 쓴다(D-572).
 * 읽기만 한다. mine = 팀장 · 고객 설정(제목 · 설명만 쉬운 말로 — 단추 · 파일은 같다).
 */
function ExportPanel({ mine = false }: { mine?: boolean }) {
  const { showToast } = useToast()
  const { currentWorkspaceId, workspaces } = useAuth()
  /**
   * D-549 SAFE-5 서류 원본 전부 — 업체마다 폴더 · 칸 이름 그대로 압축 하나(백업 파일에는 목록만 들어간다).
   * 읽기만 한다. 너무 크면(300MB) 그 뒤는 목록에만 — 업체 서류함 [원본 내려받기] 로 나눠 받게.
   */
  const [originals, setOriginals] = useState<{ done: number; total: number } | null>(null)
  const [originalsLine, setOriginalsLine] = useState('')
  async function handleOriginals() {
    if (originals || !currentWorkspaceId) return
    setOriginals({ done: 0, total: 0 })
    setOriginalsLine('')
    try {
      const records = await listClients(currentWorkspaceId)
      const today = todayLocalDate()
      const r = await buildOriginalsZip(records.map((record) => ({ record })), {
        fetchBytes: fetchDocumentBytes,
        today,
        title: '작업공간 서류 원본 전부',
        onProgress: (done, total) => setOriginals({ done, total }),
      })
      const name = workspaces.find((w) => w.workspaceId === currentWorkspaceId)?.workspace?.name ?? ''
      if (r.got > 0) saveBytesAs(r.zip, originalsZipName('workspace', name, today))
      setOriginalsLine(originalsDoneLine(r, true))
    } catch {
      setOriginalsLine('업체 목록을 읽지 못해 내려받지 못했어요 — 인터넷을 확인하고 다시 눌러 주세요.')
    } finally {
      setOriginals(null)
    }
  }
  /** D-528 작업공간 전체 내보내기 — 고객 관리 › 더보기 › [백업 내려받기] 와 같은 함수 · 같은 파일 */
  const [exporting, setExporting] = useState(false)
  async function handleExport() {
    setExporting(true)
    try {
      const { line } = await exportWorkspace(currentWorkspaceId, true, todayLocalDate())
      showToast(line)
    } catch {
      showToast('업체 목록을 읽지 못해 내려받지 못했어요 — 인터넷을 확인하고 다시 눌러 주세요.')
    } finally {
      setExporting(false)
    }
  }

  return (
    <Panel title={mine ? '내 자료 내려받기' : '작업공간 전체 내보내기'}>
      <p className="t-sub break-keep text-slate-600">
        {mine
          ? '내 업체 · 서류 목록 · 업무 일기 · 기록을 파일 하나로 내려받아요. 읽기만 해요 — 아무것도 바꾸거나 지우지 않아요. 서류 원본(PDF · 사진)은 [서류 원본 파일 전부] 로 따로 받아요.'
          : '업체 · 서류 파일 목록 · 업무 일기 · 모듈 기록을 파일 하나로 내려받아요. 읽기만 해요 — 아무것도 바꾸지 않아요. 고객 관리 › 더보기 › [백업 내려받기] 와 같은 파일이에요. 서류 원본 파일(PDF · 사진)은 [서류 원본 파일 전부] 로 따로 받아요.'}
      </p>
      <Button variant="secondary" className="mt-3" onClick={() => void handleExport()} disabled={exporting || !currentWorkspaceId} data-testid="settings-export" data-guide="fn-export">
        <Download aria-hidden="true" className="size-4" />
        {exporting ? '모으는 중…' : '전체 내려받기'}
      </Button>
      {/* D-549 SAFE-5 원본 파일(PDF · 사진 …)은 위 파일에 목록만 — 원본은 여기서 압축 하나로 */}
      <Button variant="secondary" className="mt-3 ml-0 sm:ml-2" onClick={() => void handleOriginals()} disabled={!!originals || !currentWorkspaceId} data-testid="settings-originals">
        <FileArchive aria-hidden="true" className="size-4" />
        {originals ? (originals.total ? `원본 받는 중 ${originals.done} / ${originals.total}` : '업체 목록 읽는 중…') : '서류 원본 파일 전부(ZIP)'}
      </Button>
      {originalsLine && (
        <p role="status" className="t-sub mt-2 break-keep text-slate-800" data-testid="settings-originals-done">
          {originalsLine}
        </p>
      )}
      {/* D-536 이 파일로 되살아나는 것 · 보관용 · 담기지 않는 것(접어 둠) */}
      <div className="mt-3">
        <BackupScopeNote />
      </div>
    </Panel>
  )
}

function DataPanelSupabase({ focus = '' }: { focus?: string }) {
  const { showToast } = useToast()
  const [confirmClear, setConfirmClear] = useState(false)
  const [busy, setBusy] = useState(false)
  function handleClear() {
    setBusy(true)
    try {
      // 정리 전 반드시 백업을 내려받는다.
      downloadLocalBackup()
      clearLocalDomainData()
      notifyStoreChanged()
      showToast('로컬 백업을 내려받고 로컬 원본을 정리했습니다.')
      setConfirmClear(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <ExportPanel />

      {/* D-550 SYNC-5 다른 기기 때문에 덮인 내용 — 보관된 것이 있을 때만(알림 줄이 데려오면 '없어요' 한 줄) */}
      <OverwrittenPanel focus={focus === 'overwritten'} />

      <Panel title="로컬 데이터 가져오기">
        <HelpNote summary="이 브라우저의 로컬 데이터를 현재 작업공간(클라우드)로 옮깁니다. 멱등하며 원본은 지워지지 않습니다." />
        <div className="mt-4">
          <ImportWizard />
        </div>
      </Panel>

      <Panel title="로컬 원본 정리">
        <p className="text-[0.875rem] break-keep text-slate-500">
          클라우드로 가져오기를 마친 뒤, 이 브라우저에 남은 로컬 원본을 정리할 수 있습니다. 정리 전 자동으로 JSON 백업을 내려받습니다.
        </p>
        <Button variant="secondary" className="mt-4" onClick={() => setConfirmClear(true)}>
          가져온 로컬 데이터 정리
        </Button>
      </Panel>

      <ConfirmModal
        open={confirmClear}
        title="로컬 원본 정리"
        message="이 브라우저의 로컬 도메인 데이터를 정리합니다. 진행하면 먼저 JSON 백업을 내려받은 뒤 삭제합니다."
        warning="클라우드로 가져오기를 완료했는지 먼저 확인하세요. 이 작업은 되돌릴 수 없습니다(백업 파일로만 복원 가능)."
        confirmLabel="백업 후 정리"
        danger
        busy={busy}
        onConfirm={handleClear}
        onCancel={() => setConfirmClear(false)}
      />
    </>
  )
}

/** D-290 계정 · 보기 — 클라우드에서만 더하는 줄: 계정 바꾸기(대표) · 피드백(팀장: 보내기 / 대표: 받은 함) */
function CloudAccountView() {
  const { access } = useAuth()
  const pilot = useIsPilot()
  // D-568 구독 고객에게는 팀장용 설문 대신 [문의하기](문의 창구가 열려 있을 때만 줄을 그린다)
  const customer = useCustomerAudience()
  const support = useSupportState(customer)
  const modelPick = useModelPickShown()
  return (
    <AccountViewPanel portal={!pilot}>
      {access === 'full' && (
        <AccountViewRow label="계정 바꾸기" hint="이 기기에서 로그인했던 다른 계정으로 — 비밀번호만 넣으면 됩니다." testId="settings-account-switch">
          <AccountSwitchItems tone="light" signout={false} empty={<p className="t-sub break-keep text-slate-500">이 기기에서 로그인했던 다른 계정이 없어요. 다른 계정으로 한 번 로그인하면 여기에 생깁니다.</p>} />
        </AccountViewRow>
      )}
      {customer ? (
        <>
          {support === 'ready' && (
            <AccountViewRow label="문의하기" hint="궁금한 점 · 불편한 점을 적어 보내면 운영자가 읽고 답해 드려요." testId="settings-feedback">
              <FeedbackNavButton tone="light" />
            </AccountViewRow>
          )}
          {/* D-570 고객 화면은 처음에 단순하게 — 모델 고르기는 원하는 사람만 꺼내 쓴다 */}
          <AccountViewRow label="AI 모델 고르기 단추" hint="AI 단추 옆에 모델을 고르는 단추를 보일지 정해요. 숨겨도 AI 는 그대로 쓸 수 있어요." testId="settings-model-pick">
            <div role="radiogroup" aria-label="AI 모델 고르기 단추" className="grid grid-cols-2 gap-1 rounded-(--radius-control) bg-slate-100 p-0.5">
              {(
                [
                  [false, '숨기기'],
                  [true, '보이기'],
                ] as const
              ).map(([v, l]) => (
                <button
                  key={l}
                  type="button"
                  role="radio"
                  aria-checked={modelPick === v}
                  onClick={() => setModelPickShown(v)}
                  data-testid="settings-model-pick-option"
                  data-value={v ? 'show' : 'hide'}
                  className={`tap min-h-11 rounded-[8px] px-3 text-[0.9375rem] font-semibold ${modelPick === v ? 'bg-white text-slate-900 shadow-(--shadow-card)' : 'text-slate-600'}`}
                >
                  {l}
                </button>
              ))}
            </div>
          </AccountViewRow>
        </>
      ) : (
        <AccountViewRow label={pilot ? '개발자에게 피드백' : '받은 피드백함'} hint={pilot ? '불편한 점 · 바라는 점을 설문으로 보냅니다.' : '팀장이 보낸 설문 · 의견을 봅니다.'} testId="settings-feedback">
          <FeedbackNavButton tone="light" />
        </AccountViewRow>
      )}
    </AccountViewPanel>
  )
}

export function SupabaseSettingsView() {
  // D-550 알림 줄이 ?tab=data&focus=overwritten 으로 데려온다 — 처음 탭만 정하고 그 뒤는 누른 탭
  const [params] = useSearchParams()
  const focus = params.get('focus') ?? ''
  // D-819 '비밀번호 바꾸고 싶어'(말) 는 ?pw=1 로 데려온다 — 그 칸을 펼친 채
  const wantPw = params.get('pw') === '1'
  // D-635 종 '가입 신청' 은 ?tab=workspace&focus=signup 으로 데려온다
  // D-690 ?tab=system — 고객 화면 켜짐 점검(운영 SQL 뒤 안내서에서 바로 오게)
  const [tab, setTab] = useState<TabKey>(() => (params.get('tab') === 'data' ? 'data' : params.get('tab') === 'workspace' ? 'workspace' : params.get('tab') === 'system' ? 'system' : 'me'))
  // 설정 화면을 연 채로 종을 눌러도(같은 화면 · 주소만 바뀜) 그 탭으로
  const tabParam = params.get('tab')
  useEffect(() => {
    if (tabParam === 'data' || tabParam === 'workspace' || tabParam === 'system') setTab(tabParam)
  }, [tabParam])
  const { session, workspaces, currentWorkspaceId } = useAuth()
  const current = workspaces.find((w) => w.workspaceId === currentWorkspaceId)
  const roleLabel: Record<string, string> = { owner: '소유자', admin: '관리자', editor: '편집자', viewer: '뷰어' }
  // D-162: Pilot 에게는 '내 설정' 하나만 — 구성원 · 데이터 가져오기(이 브라우저 자료를 작업공간으로) · 시스템 · 고급 기능 · 사용법 설정은 없다
  const pilot = useIsPilot()
  if (pilot) {
    return (
      <div className="mx-auto flex w-full max-w-[1000px] flex-col gap-5" data-testid="settings-pilot">
        <PageHeader title="설정" description="내 계정과 화면 표시를 바꿉니다." />
        <CloudAccountView />
        {/* SAAS-1 내 브랜드 · AI 설정 — AI 가 이 사람의 업종 · 말투 · 사실로 */}
        <BrandSettingsPanel />
        {/* D-749 요금제 · 결제(구독 고객 · 결제 켜짐 · 0040 뒤에만) */}
        <BillingPanel focus={focus === 'billing'} />
        {/* D-750 설문 5개 → 무료 7일 더 — 결제 칸이 없을 때(결제 받기 꺼짐)만 따로 한 줄(결제 칸이 있으면 그 안에) */}
        <TrialSurveyLine />
        {/* SAAS-2 이번 달 AI 사용량(서버 장부가 센 값) */}
        <AiUsagePanel focus={focus === 'usage'} />
        <Panel title="내 정보">
          <NameEditor />
          <SettingRow label="이메일">{session?.user.email ?? '—'}</SettingRow>
          <PasswordEditor open={wantPw} />
          <SettingRow label="작업공간">{current?.workspace?.name ?? '—'}</SettingRow>
        </Panel>
        {/* L-27 · D-608 대표님의 내 고객 자료 보기 — 허락 · 닫기 · 거절 · 지난 기록(대표 계정이 구성원일 때만 · 서버 0026 뒤) */}
        <ViewConsentPanel focus={focus === 'consent'} />
        {/* D-550 팀장 작업공간의 덮인 내용(있을 때만) */}
        <OverwrittenPanel focus={focus === 'overwritten'} />
        <TextScalePanel />
        <ModuleStartPanel />
        <AppearancePanel />
        {/* D-572 내 자료 내려받기 — 약관 · 안내 글이 약속한 것(언제든 통째로). 읽기만 한다 · 대표 설정 › 데이터와 같은 단추 */}
        <ExportPanel mine />
      </div>
    )
  }
  return (
    <div className="mx-auto flex w-full max-w-[1000px] flex-col gap-5">
      <PageHeader title="설정" description="내 계정·작업공간·데이터·시스템을 관리합니다." />
      <TabNav active={tab} onChange={setTab} />
      {tab === 'me' && (
        <>
          <CloudAccountView />
          <Panel title="내 정보">
            <NameEditor />
            <SettingRow label="이메일">{session?.user.email ?? '—'}</SettingRow>
            <PasswordEditor open={wantPw} />
            <SettingRow label="현재 작업공간">{current?.workspace?.name ?? '—'}</SettingRow>
            <SettingRow label="내 역할">{current ? roleLabel[current.role] : '—'}</SettingRow>
          </Panel>
          <BrandSettingsPanel />
          <TextScalePanel />
          <ModuleStartPanel />
          <AppearancePanel />
          <FeatureVisibilityPanel />
        </>
      )}
      {tab === 'workspace' && (
        <>
          <Panel title={`작업공간 · ${current?.workspace?.name ?? ''}`}>
            <WorkspaceMembersPanel />
          </Panel>
          {/* D-635 가입 신청 승인 · 거절 — 대표(운영자)에게만 · 서버 0029 뒤에만 보인다 */}
          <SignupRequestsPanel focus={focus === 'signup'} />
          {/* L-7 · D-610 가입하면 바로 쓰기 — 대표(운영자)에게만 · 서버 0028 뒤에만 보인다 */}
          <SelfSignupPanel />
          {/* D-749 요금제 · 결제(구독 고객) — 대표만 · 0040 뒤에만 */}
          <BillingAdminPanel focus={focus === 'billing-admin'} />
        </>
      )}
      {tab === 'data' && <DataPanelSupabase focus={focus} />}
      {tab === 'system' && <SupabaseHealthPanel />}
      {tab === 'system' && <GrowthCenterEntry />}
      {tab === 'system' && <GrowthStatusPanel />}
      {tab === 'system' && <SystemPanel mode="supabase" connection={<CloudSaveStatus state="saved" />} />}
    </div>
  )
}
