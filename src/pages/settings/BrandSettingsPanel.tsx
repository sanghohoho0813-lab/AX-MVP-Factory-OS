/**
 * SAAS-1 설정 › 내 브랜드 · AI 설정 — 이 작업공간의 AI 가 누구의 말투 · 업종 · 사실로 쓰는가.
 *
 *  - 대표가 아닌 계정(팀장 · 구독 고객 · 대표가 팀장 화면으로 볼 때): 칸을 채우고 저장 → 다음 AI 답부터 이 설정으로.
 *  - 대표 계정: AI 는 지금 '미래AI랩 · 김팀장' 기준을 그대로 쓴다 — 바꾸는 칸을 보여 주지 않는다(작동하지 않는 칸을 두지 않는다).
 * 저장이 실패해도 적은 것은 그대로 둔다(D-160 튼튼하게).
 */
import { forgetDraft, keepDraft, keptDraft } from '../../lib/useSessionDraft'
import { useContext, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Panel } from '../../components/ui/Panel'
import { Button } from '../../components/ui/Button'
import { useToast } from '../../components/ui/toastContext'
import { AuthContext } from '../../auth/authContext'
import { useIsPilot } from '../../auth/osAccess'
import { BRAND_FIELDS, brandFilled, brandSummary, emptyBrand, loadBrand, saveBrand, useBrandProfile, type BrandKey, type BrandProfile } from '../../services/brandProfile'

export function BrandSettingsPanel() {
  const customer = useIsPilot()
  if (!customer) {
    return (
      <Panel title="내 브랜드 · AI 설정">
        {/* D-754 대표 계정 AI 도 내 정보에 적은 것을 더해 씀(지금 기준 — 미래AI랩 · 김팀장 · 채널 설정 — 은 그대로) */}
        <p className="t-sub break-keep text-slate-600" data-testid="brand-owner-note">
          AI 는 지금 쓰는 기준(미래AI랩 · 김팀장 · 채널 설정)에 더해, 내 정보에 적은 회사 · 말투 · 기억할 것을 같이 씁니다.{' '}
          <Link to="/me" className="font-semibold text-brand-700 underline" data-testid="brand-open-me">
            내 정보 열기 →
          </Link>
        </p>
      </Panel>
    )
  }
  return <BrandForm />
}

const KEEP = 'axmvp.draft.brand'

function BrandForm() {
  const workspaceId = useContext(AuthContext)?.currentWorkspaceId ?? null
  const stored = useBrandProfile()
  const { showToast } = useToast()
  const [draft, setDraft] = useState<BrandProfile>(emptyBrand())
  const [resumed, setResumed] = useState(false)
  const [ready, setReady] = useState(false)
  const [saving, setSaving] = useState(false)
  const [readFail, setReadFail] = useState(false)
  const [tries, setTries] = useState(0)
  // D-566 마케팅 시작 길의 '끝인사 적기' 가 ?brand=more 로 데려온다 — 그 칸이 든 '더 적기' 를 펼친 채
  const wantMore = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('brand') === 'more'
  const [more, setMore] = useState(wantMore)

  useEffect(() => {
    let alive = true
    setReadFail(false)
    loadBrand(workspaceId)
      .then((p) => {
        if (!alive) return
        // D-1048 적다가 다른 화면에 다녀왔으면 고치던 칸만 이어서
        const kept = keptDraft<Partial<BrandProfile>>(KEEP)
        setResumed(!!kept)
        setDraft({ ...p, ...(kept ?? {}) })
        setMore(wantMore || Boolean(p.intro || p.facts || p.avoid || p.ending || p.benchmarks || kept?.facts || kept?.avoid || kept?.ending || kept?.benchmarks))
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

  // D-1041 그 칸으로 데려왔으면 바로 보이게 — 예전에는 설정 맨 위에 멈춰 끝인사 칸이 한참 아래에 있었다
  const went = useRef(false)
  useEffect(() => {
    if (!wantMore || !ready || went.current) return
    went.current = true
    const go = () => {
      const el = document.querySelector<HTMLElement>('[data-testid="brand-ending"]')
      if (!el) return
      el.scrollIntoView({ block: 'center' })
      el.focus({ preventScroll: true })
    }
    go()
    // 위쪽 칸들이 늦게 그려져 밀리면 한 번 더 맞춘다(그 사이 다른 칸을 눌렀으면 그대로 둔다)
    const t = window.setTimeout(() => {
      if (document.activeElement === document.querySelector('[data-testid="brand-ending"]')) go()
    }, 700)
    return () => window.clearTimeout(t)
  }, [wantMore, ready])

  const changed = BRAND_FIELDS.some((f) => !f.extra && draft[f.key] !== stored.profile[f.key])
  const write = (key: BrandKey, value: string) => {
    const next = { ...draft, [key]: value }
    setDraft(next)
    keepDraft(KEEP, Object.fromEntries(BRAND_FIELDS.filter((f) => !f.extra && next[f.key] !== stored.profile[f.key]).map((f) => [f.key, next[f.key]])))
  }
  const filled = brandFilled(draft)
  const save = async () => {
    setSaving(true)
    try {
      // D-754 내 정보에서 적은 칸(내 회사 · 기억할 것)은 저장된 값 그대로 — 이 칸에서 고친 것만 얹는다
      const next: BrandProfile = { ...stored.profile }
      for (const f of BRAND_FIELDS) if (!f.extra) next[f.key] = draft[f.key]
      const p = await saveBrand(workspaceId, next)
      setDraft(p)
      forgetDraft(KEEP)
      setResumed(false)
      showToast('저장했어요 — 다음 AI 답부터 이 설정으로 씁니다.')
    } catch {
      // 적은 것은 그대로 둔다
      showToast('저장하지 못했습니다 — 적은 내용은 그대로 있어요. 잠시 뒤 다시 눌러 주세요.')
    } finally {
      setSaving(false)
    }
  }
  const input = 'mt-1 w-full min-w-0 rounded-(--radius-control) border border-slate-300 px-3 py-2.5 text-[1rem]'
  const field = (f: (typeof BRAND_FIELDS)[number]) => (
    <label key={f.key} className={`min-w-0 text-[0.875rem] text-slate-600 ${f.long ? 'md:col-span-2' : ''}`}>
      <span className="font-semibold text-slate-700">{f.label}</span>
      {f.long ? (
        <textarea value={draft[f.key]} onChange={(e) => write(f.key, e.target.value.slice(0, f.max))} placeholder={f.placeholder} rows={2} className={`${input} resize-y`} data-testid={`brand-${f.key}`} />
      ) : (
        <input value={draft[f.key]} onChange={(e) => write(f.key, e.target.value.slice(0, f.max))} placeholder={f.placeholder} className={input} data-testid={`brand-${f.key}`} />
      )}
    </label>
  )

  return (
    <Panel title="내 브랜드 · AI 설정">
      <div className="flex flex-col gap-4" data-testid="brand-settings" data-ready={ready ? '1' : '0'}>
        <p className="t-sub break-keep text-slate-600">
          AI 가 내 업종 · 말투 · 고객에 맞춰 씁니다. <b className="font-semibold text-slate-800">확인된 사실</b> 칸에 적은 숫자 · 경력만 사실로 쓰고, 적지 않은 실적은 만들지 않습니다.
        </p>
        {readFail && (
          <p className="t-sub break-keep text-rose-700" data-testid="brand-read-fail">
            적어 둔 내용을 읽지 못해 빈 칸으로 보여요 — 지워진 것이 아니에요.{' '}
            <button type="button" onClick={() => setTries((n) => n + 1)} className="tap font-semibold underline underline-offset-2">
              다시 읽기
            </button>
          </p>
        )}
        {resumed && (
          <p className="t-sub break-keep text-slate-700" data-testid="brand-resumed">
            적다 만 내용을 이어서 보여 드려요 — 아직 저장 전이에요.{' '}
            <button
              type="button"
              onClick={() => {
                forgetDraft(KEEP)
                setResumed(false)
                setDraft(stored.profile)
              }}
              className="tap min-h-10 font-semibold text-brand-700 underline underline-offset-2"
            >
              저장된 것으로
            </button>
          </p>
        )}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">{BRAND_FIELDS.filter((f) => f.core).map(field)}</div>
        {/* D-754 내 회사(사업자) · AI 가 기억할 것은 내 정보 화면에서 */}
        <button type="button" onClick={() => setMore((v) => !v)} aria-expanded={more} className="tap t-sub self-start font-semibold text-brand-700 underline-offset-2 hover:underline" data-testid="brand-more">
          {more ? '자세한 칸 접기' : '더 자세히(선택) — 하는 일 · 확인된 사실 · 쓰지 않는 말 · 끝인사 · 참고 채널'}
        </button>
        {more && <div className="grid grid-cols-1 gap-3 md:grid-cols-2">{BRAND_FIELDS.filter((f) => !f.core && !f.extra).map(field)}</div>}
        <Link to="/me" className="t-sub self-start font-semibold text-brand-700 underline" data-testid="brand-open-me">
          내 회사(사업자) · AI 가 기억할 것은 내 정보에서 →
        </Link>
        <div className="rounded-(--radius-control) border border-slate-200 bg-slate-50 px-3 py-2.5" data-testid="brand-preview">
          <p className="t-meta font-semibold text-slate-500">AI 는 이렇게 씁니다 · 핵심 {filled.done}/{filled.total}칸</p>
          <p className="t-sub mt-0.5 break-keep text-slate-800">{brandSummary(draft)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary" onClick={() => void save()} disabled={saving || !ready || !changed} data-testid="brand-save" data-guide="fn-brand">
            {saving ? '저장 중…' : changed ? '저장' : '저장됨'}
          </Button>
          {!workspaceId && <span className="t-meta text-slate-500">이 브라우저에만 저장됩니다(로그인하면 작업공간에 저장)</span>}
        </div>
      </div>
    </Panel>
  )
}
