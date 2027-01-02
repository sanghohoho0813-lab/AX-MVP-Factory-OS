/**
 * D-754 내 정보(/me) — 왼쪽 아래 이름 · 머리줄 사용자 메뉴 · 휴대폰 더보기의 이름 줄에서 열린다.
 *
 * 대표: "LLM 처럼 내 사용자 정보를 넣어 두면 다 기억하잖아 — 김상호 대표뿐 아니라 쓰는 사람마다 자기 정보 · 내 회사 정보를 넣으면
 *        그걸 바탕으로 AI 가 마케팅 · 브랜딩 할 때도 그 기반으로 나오게. 내 사업자도 실제로 등록하는 기능을 따로."
 *
 *  - 첫 화면은 묶음 네 줄(나에 대해 · 내 회사 · 사업자 · AI 에게 바라는 것 · AI 가 기억할 것)만 — 누르면 아래 판에서 그 묶음 칸을 적고 [저장].
 *  - 저장은 지금 작업공간의 '내 브랜드' 한 줄(services/brandProfile) — 모든 AI 단추 · 대화창 · AI 비서가 요청마다 같이 보낸다(callAssist).
 *    대표 계정은 지금 규칙 그대로 + [내 정보] 묶음, 팀장 · 구독 고객은 첫 줄 · [내 브랜드] 로.
 *  - 사업자등록번호 · 주소 · 받을 계좌는 저장만 하고 AI 에 보내지 않는다(화면 · 서버 둘 다).
 *  - 저장이 실패해도 적은 것은 판에 그대로 둔다(D-160).
 */
import { Fragment, Suspense, lazy, useContext, useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronRight, Lock } from 'lucide-react'
import { AuthContext } from '../auth/authContext'
import { ScreenTitle, BottomSheet } from '../components/ui/primitives'
import { Button } from '../components/ui/Button'
import { useToast } from '../components/ui/toastContext'
import { errorText } from '../lib/errorText'
import { TrackFactButton } from '../components/sales/TrackFactButton'
import { accountText } from '../services/outbound'
import {
  BRAND_FIELDS,
  BRAND_GROUPS,
  emptyBrand,
  groupFilled,
  loadBrand,
  saveBrand,
  useBrandProfile,
  type BrandGroup,
  type BrandProfile,
} from '../services/brandProfile'

/** D-1135 처음 만나는 분께 보낼 한 장 — 눌렀을 때만 받는다 */
const IntroSheet = lazy(() => import('../components/ops/IntroSheet').then((m) => ({ default: m.IntroSheet })))

export function MePage() {
  const workspaceId = useContext(AuthContext)?.currentWorkspaceId ?? null
  const stored = useBrandProfile()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const [base, setBase] = useState<BrandProfile>(emptyBrand())
  const [ready, setReady] = useState(false)
  const [readFail, setReadFail] = useState(false)
  const [tries, setTries] = useState(0)
  // D-1028 보낼 안내의 '받을 계좌를 적어 두면 …' — ?open=company&at=bank 로 오면 그 묶음을 한 번 열고 그 칸에 커서
  const [params, setParams] = useSearchParams()
  const [open, setOpen] = useState<BrandGroup | null>(null)
  const [at, setAt] = useState('')
  const [intro, setIntro] = useState(false)
  const want = params.get('open')
  const wantAt = params.get('at') ?? ''
  const wantIntro = params.get('intro') === '1'
  useEffect(() => {
    if (!want || !ready) return
    if (BRAND_GROUPS.some((g) => g.key === want)) {
      setOpen(want as BrandGroup)
      setAt(wantAt)
    }
    setParams({}, { replace: true })
  }, [want, wantAt, ready, setParams])
  useEffect(() => {
    if (!wantIntro) return
    setIntro(true)
    setParams({}, { replace: true })
  }, [wantIntro, setParams])

  useEffect(() => {
    let alive = true
    setReadFail(false)
    loadBrand(workspaceId)
      .then((p) => {
        if (!alive) return
        setBase(p)
        setReady(true)
      })
      .catch(() => {
        if (!alive) return
        setReadFail(true)
        setReady(true)
      })
    return () => {
      alive = false
    }
  }, [workspaceId, tries])
  // 다른 화면(설정 › 내 브랜드 · 마케팅 첫 설정)에서 고친 것도 따라온다
  useEffect(() => {
    if (stored.loaded && stored.workspaceId === workspaceId) setBase(stored.profile)
  }, [stored, workspaceId])

  const save = async (next: BrandProfile): Promise<boolean> => {
    try {
      const p = await saveBrand(workspaceId, next)
      setBase(p)
      // AI 에 안 보내는 칸(사업자등록번호 · 주소 · 받을 계좌)만 고쳤으면 AI 이야기를 하지 않는다
      const forAi = BRAND_FIELDS.some((f) => !f.local && next[f.key] !== base[f.key])
      const bank = next.bank !== base.bank && accountText(next.bank) !== ''
      showToast(
        forAi ? '저장했어요 — 다음 AI 답부터 이 내용을 기억하고 써요.' : bank ? '저장했어요 — 입금 안내 문구에 이 계좌가 같이 들어가요.' : '저장했어요.',
        bank ? { label: '보낼 안내 보기', onClick: () => navigate('/?notices=1') } : undefined,
      )
      return true
    } catch (cause) {
      showToast(errorText(cause, '저장하지 못했어요 — 적은 내용은 그대로 있어요. 잠시 뒤 다시 눌러 주세요.'))
      return false
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4" data-testid="me-page" data-ready={ready ? '1' : '0'}>
      <ScreenTitle title="내 정보" sub="적어 두면 AI 가 기억하고 써요" />
      {readFail && !(stored.loaded && stored.workspaceId === workspaceId) && (
        <p className="t-sub break-keep text-rose-700" data-testid="me-read-fail">
          적어 둔 내용을 읽지 못해 비어 보여요 — 지워진 것이 아니에요.{' '}
          <button type="button" onClick={() => setTries((n) => n + 1)} className="tap font-semibold underline underline-offset-2">
            다시 읽기
          </button>
        </p>
      )}
      <ul className="flex flex-col divide-y divide-slate-100 rounded-(--radius-card) border border-slate-200 bg-white">
        {BRAND_GROUPS.map((g) => {
          const f = groupFilled(base, g.key)
          return (
            <li key={g.key}>
              <button
                type="button"
                onClick={() => setOpen(g.key)}
                disabled={!ready}
                data-testid="me-group"
                data-group={g.key}
                className="tap flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50 disabled:opacity-60"
              >
                <span className="min-w-0 flex-1">
                  <span className="t-body block font-semibold text-slate-900">{g.title}</span>
                  <span className="t-meta block break-keep text-slate-500">{g.hint}</span>
                </span>
                <span className={`t-sub shrink-0 font-semibold ${f.done > 0 ? 'text-brand-700' : 'text-slate-400'}`} data-testid="me-group-count">
                  {f.done > 0 ? `${f.done}/${f.total}` : '비어 있음'}
                </span>
                <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
              </button>
            </li>
          )
        })}
      </ul>
      <button
        type="button"
        onClick={() => setIntro(true)}
        data-testid="me-intro"
        data-guide="fn-intro-card"
        className="tap flex min-h-16 w-full items-center gap-3 rounded-(--radius-card) border border-slate-200 bg-white px-4 py-3 text-left hover:bg-slate-50"
      >
        <span className="min-w-0 flex-1">
          <span className="t-body block font-semibold text-slate-900">내 소개 한 장</span>
          <span className="t-meta block break-keep text-slate-500">처음 만나는 분께 보낼 그림</span>
        </span>
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
      </button>
      {intro && (
        <Suspense fallback={null}>
          <IntroSheet workspaceId={workspaceId} onClose={() => setIntro(false)} />
        </Suspense>
      )}
      {open && <GroupSheet
          workspaceId={workspaceId}
          key={open}
          group={open}
          at={at}
          base={base}
          onSave={save}
          onClose={() => {
            setOpen(null)
            setAt('')
          }}
        />}
    </div>
  )
}

function GroupSheet({ workspaceId, group, at, base, onSave, onClose }: { workspaceId: string | null; group: BrandGroup; /** 열자마자 커서를 둘 칸 */ at: string; base: BrandProfile; onSave: (next: BrandProfile) => Promise<boolean>; onClose: () => void }) {
  const meta = BRAND_GROUPS.find((g) => g.key === group)
  const fields = BRAND_FIELDS.filter((f) => f.group === group)
  const [draft, setDraft] = useState<BrandProfile>(base)
  const [saving, setSaving] = useState(false)
  const [confirmClose, setConfirmClose] = useState(false)
  const changed = fields.some((f) => draft[f.key] !== base[f.key])
  const save = async () => {
    setSaving(true)
    // 다른 묶음은 저장된 값 그대로 — 이 판에서 고친 칸만 얹는다
    const next = { ...base }
    for (const f of fields) next[f.key] = draft[f.key]
    const ok = await onSave(next)
    setSaving(false)
    if (ok) onClose()
  }
  const requestClose = () => (changed ? setConfirmClose(true) : onClose())
  const input = 't-body mt-1 w-full min-w-0 rounded-(--radius-control) border border-slate-300 px-3 py-2.5 focus:border-brand-500 focus:outline-none'
  return (
    <BottomSheet
      title={meta?.title ?? '내 정보'}
      onClose={requestClose}
      footer={
        confirmClose ? (
          <div role="alertdialog" aria-label="적던 것 닫기 확인" data-testid="me-close-confirm" className="flex flex-col gap-2">
            <p className="t-body font-semibold break-keep text-slate-900">고친 내용이 있어요. 저장할까요?</p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button onClick={() => setConfirmClose(false)}>계속 고치기</Button>
              <Button onClick={onClose}>저장 안 하고 닫기</Button>
              <Button variant="primary" disabled={saving} onClick={() => void save()}>
                저장하고 닫기
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-end gap-2">
            <Button onClick={requestClose}>닫기</Button>
            <Button variant="primary" onClick={() => void save()} disabled={saving || !changed} data-testid="me-save">
              {saving ? '저장 중…' : changed ? '저장' : '저장됨'}
            </Button>
          </div>
        )
      }
    >
      <div className="flex flex-col gap-3" data-testid="me-sheet" data-group={group}>
        {group === 'remember' && <p className="t-sub break-keep text-slate-600">줄마다 하나씩 적어 두면 AI 가 글 · 답을 쓸 때 늘 참고해요.</p>}
        {group === 'me' && <p className="t-sub break-keep text-slate-600">AI 는 '확인된 사실' 에 적은 경력 · 숫자만 사실로 써요.</p>}
        {fields.map((f) => (
          <Fragment key={f.key}>
          <label className="flex min-w-0 flex-col">
            <span className="t-sub flex items-center gap-1.5 font-semibold text-slate-700">
              {f.label}
              {f.local && (
                <span className="t-meta inline-flex items-center gap-1 font-medium text-slate-500" data-testid="me-local">
                  <Lock aria-hidden="true" className="size-3.5" />
                  AI 에 안 보냄
                </span>
              )}
            </span>
            {f.long ? (
              <textarea
                value={draft[f.key]}
                onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value.slice(0, f.max) })}
                placeholder={f.placeholder}
                rows={f.key === 'remember' ? 6 : 3}
                className={`${input} resize-y`}
                data-testid={`me-${f.key}`}
              />
            ) : (
              <input value={draft[f.key]} onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value.slice(0, f.max) })} placeholder={f.placeholder} className={input} data-testid={`me-${f.key}`} autoFocus={f.key === at} />
            )}
          </label>
          {f.key === 'facts' && <TrackFactButton workspaceId={workspaceId} value={draft.facts} max={f.max} onPut={(facts) => setDraft((d) => ({ ...d, facts }))} />}
          </Fragment>
        ))}
      </div>
    </BottomSheet>
  )
}
