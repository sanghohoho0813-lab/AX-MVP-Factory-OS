/**
 * D-220: 홈페이지 만들기 · 홍보 글 만들기 — '누구 것을 만들까요?'
 *
 * 예전에는 '어느 업체' 목록 하나뿐이라 잠재고객 · 컨설턴트 고객이 섞여 있어도 구분이 없었고, 고객 관리에 없는 곳은 만들 수 없었다.
 * 이제 계약 고객 · 잠재고객 · 컨설턴트 · 가상(직접 넣은 업체 · 컨설턴트)으로 나눠 보고, 가상으로 바로 만들어 볼 수 있다.
 * D-627 대표 "목차를 눌러 들어갔을 때 한 화면 글자 수를 엄격하게 — 여러 번 누르더라도 하나하나 더 나오게" —
 *   제목 아래 설명은 ?(help) · '고객 관리에 없어도' 는 접힌 한 줄(누르면 미래AI랩 · 가상 업체 · 컨설턴트 단추) ·
 *   거르기 칩은 0곳인 묶음을 숨김(전체 · 고른 것은 늘) · 목록은 다섯 줄 + [n곳 더 보기](누를 때마다 열 줄씩).
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRight, BriefcaseBusiness, Building, ChevronDown, History, Plus, Search, Sparkles } from 'lucide-react'
import { ClientsMissed } from '../shared/ClientsMissed'
import { useToolClient } from '../shared/toolClientContext'
import { matchesClientSearch } from '../../services/clientOpsSearch'
import { isContractClient } from '../../services/salesPipeline'
import { clientTypeOf } from '../../services/clientType'
import { emptyTrial, MIRAE_TRIAL_ID, miraeTrial, TRIAL_KIND_LABEL, type TrialKind, type TrialProfile } from '../../services/marketingTrial'
import type { ClientOpsRecord } from '../../types/clientOps'
import { useToast } from '../../components/ui/toastContext'
import { HelpHeading } from '../../components/ui/fold'
import { inputClass } from '../homepage/BlockFields'
import { josa } from '../../lib/josa'
import { isMarketingCustomer } from '../../services/marketing/persona'
import { TrialForm } from './TrialForm'
import { TONE } from './mkTheme'
import { useTrials } from './trialStore'

type Group = 'contract' | 'lead' | 'consultant' | 'trial'
type Filter = 'all' | Group

const GROUP_LABEL: Record<Group, string> = { contract: '계약 고객', lead: '잠재고객', consultant: '컨설턴트', trial: '가상' }
/** 한 번에 그리는 줄 수 — 넘으면 '몇 곳 더' 와 찾기 칸으로 */
const LIST_MAX = 60
/** D-627 처음 보이는 줄 수 · [더 보기] 한 번에 더 보이는 줄 수 */
const LIST_FIRST = 5
const LIST_STEP = 10

function groupOf(c: ClientOpsRecord): Group {
  if (clientTypeOf(c) === 'consultant') return 'consultant'
  return isContractClient(c) ? 'contract' : 'lead'
}

interface Row {
  id: string
  name: string
  group: Group
  href: string
  provisional: boolean
  kindLabel?: string
  search: (q: string) => boolean
}

export function SubjectPicker({
  buildPath,
  made,
  madeLabel,
  icon,
  testPrefix,
  title,
  desc,
  tone = 'violet',
  headIcon,
}: {
  buildPath: string
  /** 만든 것이 있는 곳(id → 마지막으로 고친 때) — 먼저 보이고 표시가 붙는다 */
  made: Map<string, string>
  madeLabel: (id: string) => string
  icon: (on: boolean) => ReactNode
  testPrefix: string
  title: string
  desc: string
  /** D-226 도구 색 — 홍보 글 보라 · 홈페이지 초록 */
  tone?: 'violet' | 'emerald'
  /** 제목 앞 색 아이콘 */
  headIcon?: ReactNode
}) {
  const t = TONE[tone]
  // D-638 '미래AI랩으로 만들기' 자리는 대표 계정만(팀장 · 구독 고객 화면에는 대표 회사 이름을 띄우지 않는다)
  const ownSlot = !isMarketingCustomer()
  const { loadClients, workspaceId, missed } = useToolClient()
  const trialsStore = useTrials(workspaceId)
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [clients, setClients] = useState<ClientOpsRecord[] | null>(null)
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [form, setForm] = useState<TrialProfile | null>(null)
  const [saving, setSaving] = useState(false)
  // D-627 '고객 관리에 없어도' 단추 셋은 접힌 한 줄 · 목록은 다섯 줄부터
  const [trialOpen, setTrialOpen] = useState(false)
  const [shownN, setShownN] = useState(LIST_FIRST)

  useEffect(() => {
    let alive = true
    void loadClients().then((list) => alive && setClients(list.filter((c) => !c.archivedAt)))
    return () => {
      alive = false
    }
  }, [loadClients])

  // D-231 콘텐츠 레이더 › 내 콘텐츠 [홍보 글로] — 주제(kw)를 고른 업체 화면까지 들고 간다
  const [sp] = useSearchParams()
  const kw = (sp.get('kw') ?? '').trim().slice(0, 40)
  const carry = kw ? `&kw=${encodeURIComponent(kw)}` : ''
  const rows = useMemo<Row[]>(() => {
    const out: Row[] = (clients ?? []).map((c) => ({
      id: c.id,
      name: c.companyName,
      group: groupOf(c),
      href: `${buildPath}?client=${encodeURIComponent(c.id)}${carry}`,
      provisional: !!c.provisional,
      search: (s: string) => matchesClientSearch(c, s),
    }))
    // 임시등록까지 마친 가상은 이제 고객 관리에 있다 — 여기서는 뺀다
    for (const t of trialsStore.trials.filter((x) => !x.registeredAt)) {
      const hay = [t.name, t.person, t.industry, t.phone, t.region].join(' ').toLowerCase()
      out.push({ id: t.id, name: t.name, group: 'trial', href: `${buildPath}?trial=${encodeURIComponent(t.id)}${carry}`, provisional: false, kindLabel: t.id === MIRAE_TRIAL_ID ? '우리 회사' : TRIAL_KIND_LABEL[t.kind], search: (s: string) => hay.includes(s.trim().toLowerCase()) })
    }
    return out
  }, [clients, trialsStore.trials, buildPath, carry])

  const counts = useMemo(() => {
    const n: Record<Filter, number> = { all: rows.length, contract: 0, lead: 0, consultant: 0, trial: 0 }
    for (const r of rows) n[r.group] += 1
    return n
  }, [rows])

  const list = useMemo(() => {
    const shown = rows.filter((r) => (filter === 'all' || r.group === filter) && (!q.trim() || r.search(q)))
    // 만든 곳 먼저(최근 고친 순), 그다음 가나다
    return shown.sort((a, b) => (made.get(b.id) ?? '').localeCompare(made.get(a.id) ?? '') || a.name.localeCompare(b.name, 'ko'))
  }, [rows, filter, q, made])

  // D-507 60대+ 계속 쓰기 쉽게 — 마지막으로 만든 곳 하나를 맨 위에 [이어서 하기](목록을 다시 찾지 않게)
  const last = useMemo(() => {
    let best: Row | null = null
    for (const r of rows) {
      const at = made.get(r.id)
      if (at && (!best || at > (made.get(best.id) ?? ''))) best = r
    }
    return best
  }, [rows, made])

  const openForm = (kind: TrialKind) => setForm(emptyTrial(kind))

  const saveTrial = async (p: TrialProfile) => {
    if (saving) return
    setSaving(true)
    const saved = await trialsStore.save(p)
    setSaving(false)
    if (!saved) return showToast('저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.')
    setForm(null)
    navigate(`${buildPath}?trial=${encodeURIComponent(saved.id)}${carry}`)
  }

  /** D-239 '미래AI랩으로 만들기' — 늘 같은 자리(우리 회사)라 만든 글 · 홈페이지가 한 보관함에 쌓인다. 처음 한 번만 만든다 */
  const openMirae = async () => {
    if (saving) return
    if (!trialsStore.trials.some((x) => x.id === MIRAE_TRIAL_ID)) {
      setSaving(true)
      const saved = await trialsStore.save(miraeTrial())
      setSaving(false)
      if (!saved) return showToast('미래AI랩 자리를 만들지 못했어요. 잠시 뒤 다시 눌러 주세요.')
    }
    navigate(`${buildPath}?trial=${encodeURIComponent(MIRAE_TRIAL_ID)}${carry}`)
  }

  const loading = clients === null || trialsStore.status === 'loading'

  return (
    <section className="flex flex-col gap-3 rounded-(--radius-panel) border border-slate-200 bg-white p-5 shadow-sm" data-testid={testPrefix}>
      <div>
        {/* D-627 설명 줄은 ?(help) — 제목만 */}
        <HelpHeading label={title} help={desc} className="t-section flex items-center gap-2.5 text-slate-900">
          {headIcon && <span aria-hidden="true" className={`inline-flex size-9 shrink-0 items-center justify-center rounded-lg ${t.solid}`}>{headIcon}</span>}
          {title}
        </HelpHeading>
      </div>

      {/* D-238: 콘텐츠 레이더에서 들고 온 주제가 있으면 먼저 보여 준다 — 업체를 고르면 그 화면까지 같이 간다 */}
      {kw && (
        <p className={`t-sub flex items-start gap-1.5 break-keep [overflow-wrap:anywhere] ${t.deep}`} data-testid="subject-carry-kw">
          <Sparkles className={`mt-0.5 size-4 shrink-0 ${t.text}`} aria-hidden="true" />
          <span className="min-w-0">
            콘텐츠 레이더에서 가져온 주제 <b className="font-bold">‘{kw}’</b> — 아래에서 업체를 고르면 이 주제로 바로 써요.
          </span>
        </p>
      )}

      {last && !kw && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-y border-slate-100 py-2.5" data-testid="subject-resume">
          <History aria-hidden="true" className="size-5 shrink-0 text-slate-500" />
          <span className="min-w-0 flex-1 basis-40">
            <span className="t-meta block font-semibold text-slate-600">지난번 하던 곳</span>
            <span className="t-body block font-bold break-keep text-slate-900 [overflow-wrap:anywhere]" data-testid="subject-resume-name">
              {last.name}
            </span>
            <span className={`t-meta block font-semibold ${t.text}`}>{madeLabel(last.id)}</span>
          </span>
          <Link to={last.href} className="tap t-sub inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-(--radius-control) bg-brand-600 px-4 font-bold text-white hover:bg-brand-700" data-testid="subject-resume-go">
            이어서 하기 <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
      )}

      {/* 고객 관리에 없어도 — 가상 업체 · 컨설턴트로 바로 · D-606 칠한 상자 대신 가로선 아래 한 줄 · D-627 접힌 한 줄(누르면 단추 셋) */}
      <div className="flex flex-col gap-2 border-t border-slate-100 pt-2" data-testid="trial-start" data-open={trialOpen ? '1' : '0'}>
        <button
          type="button"
          onClick={() => setTrialOpen((v) => !v)}
          aria-expanded={trialOpen}
          title={`${ownSlot ? '미래AI랩 · ' : ''}가상 업체 · 컨설턴트로 먼저 만들어 보고, 마음에 들면 임시등록하세요.`}
          className={`tap t-sub inline-flex min-h-11 items-center gap-1.5 self-start rounded-(--radius-control) px-1 font-semibold break-keep ${t.deep} hover:bg-slate-50`}
          data-testid="trial-start-open"
        >
          <Sparkles className={`size-4 shrink-0 ${t.text}`} aria-hidden="true" />
          고객 관리에 없는 곳으로 만들기
          <ChevronDown aria-hidden="true" className={`size-4 transition-transform ${trialOpen ? 'rotate-180' : ''}`} />
        </button>
        {trialOpen && (
        <p className={`t-sub break-keep ${t.deep}`}>{ownSlot ? '미래AI랩 · ' : ''}가상 업체 · 컨설턴트로 먼저 만들어 보고, 마음에 들면 임시등록하세요.</p>
        )}
        <div className={`flex flex-wrap gap-2 ${trialOpen ? '' : 'hidden'}`}>
          {/* D-239 대표 "미래AI랩으로 만들기도 있었으면 — 기록이 다 쌓이게" · D-638 대표 계정에서만(팀장 · 고객 화면에 대표 회사 이름 0) */}
          {ownSlot && <button type="button" onClick={() => void openMirae()} disabled={saving || trialsStore.status === 'loading'} className={`tap t-sub inline-flex min-h-11 items-center gap-1.5 rounded-(--radius-control) border border-transparent px-3 font-semibold shadow-sm disabled:opacity-60 ${t.solid}`} data-testid="trial-mirae">
            <Building className="size-4" aria-hidden="true" /> 미래AI랩으로 만들기
          </button>}
          <button type="button" onClick={() => openForm('company')} className={`tap t-sub inline-flex min-h-11 items-center gap-1.5 rounded-(--radius-control) border bg-white px-3 font-semibold ${t.line} ${t.deep} ${t.hover}`} data-testid="trial-new-company">
            <Plus className="size-4" aria-hidden="true" /> 가상 업체로 만들기
          </button>
          <button type="button" onClick={() => openForm('consultant')} className={`tap t-sub inline-flex min-h-11 items-center gap-1.5 rounded-(--radius-control) border bg-white px-3 font-semibold ${t.line} ${t.deep} ${t.hover}`} data-testid="trial-new-consultant">
            <BriefcaseBusiness className="size-4" aria-hidden="true" /> 컨설턴트로 만들기
          </button>
        </div>
      </div>

      {/* D-630 거르기 칩은 목록이 한 화면(다섯 줄)을 넘을 때만 — 다섯 곳 안쪽이면 다 보이므로 거를 것이 없다(줄마다 계약 고객 · 잠재고객 표시는 그대로) */}
      <div className={`flex flex-wrap gap-1.5 ${rows.length > LIST_FIRST || filter !== 'all' ? '' : 'hidden'}`} role="tablist" aria-label="누구 것인지 거르기" data-testid="subject-filters">
        {/* D-627 0곳인 묶음 칩은 숨긴다(전체 · 지금 고른 것은 늘) — 칩은 네 개 안팎 */}
        {(['all', 'contract', 'lead', 'consultant', 'trial'] as const).filter((f) => f === 'all' || f === filter || counts[f] > 0).map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            aria-selected={filter === f}
            onClick={() => {
              setFilter(f)
              setShownN(LIST_FIRST)
            }}
            className={`tap t-sub min-h-11 rounded-full border px-3 ${filter === f ? `border-transparent font-semibold shadow-sm ${t.solid}` : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`}
            data-testid="subject-filter"
            data-filter={f}
          >
            {f === 'all' ? '전체' : GROUP_LABEL[f]} {counts[f]}
          </button>
        ))}
      </div>

      <label className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 mt-0.5 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input
          className={`${inputClass} pl-9`}
          placeholder="이름 · 대표 · 전화로 찾기"
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setShownN(LIST_FIRST)
          }}
          aria-label="찾기"
          data-testid={`${testPrefix}-search`}
        />
      </label>

      {loading ? (
        <p className="t-sub text-slate-400">목록을 읽는 중…</p>
      ) : missed && list.length === 0 && filter !== 'trial' ? (
        <ClientsMissed />
      ) : list.length === 0 ? (
        <p className="t-sub break-keep text-slate-500" data-testid={`${testPrefix}-empty`}>
          {filter === 'trial' ? (
            '아직 가상으로 만든 곳이 없어요. 위의 [가상 업체로 만들기] 를 눌러 보세요.'
          ) : q.trim() || counts[filter] > 0 ? (
            '맞는 곳이 없어요.'
          ) : (
            // D-236: 업체가 하나도 없을 때 무엇을 하면 되는지
            <>
              {filter === 'all' ? '아직 등록한 업체가 없어요.' : `아직 ${josa(GROUP_LABEL[filter], '이/가')} 없어요.`}{' '}
              <Link to="/ops/clients" className={`font-semibold underline underline-offset-2 ${t.text}`}>
                고객 관리
              </Link>
              에서 업체를 먼저 등록하거나, 위의 [가상 업체로 만들기] 로 먼저 만들어 보세요.
            </>
          )}
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-slate-100">
          {list.slice(0, Math.min(shownN, LIST_MAX)).map((r) => (
            <li key={r.id}>
              <Link to={r.href} className="tap flex min-h-12 items-center gap-3 py-2 hover:bg-slate-50" data-testid={`${testPrefix}-item`} data-group={r.group}>
                {icon(made.has(r.id))}
                {/* 휴대폰에서는 '만든 것' 표시를 이름 아래 줄로 — 오른쪽에 두면 이름이 '한솔정…' 처럼 잘린다 */}
                <span className="min-w-0 flex-1">
                  <span className="t-body block truncate font-medium text-slate-800">{r.name}</span>
                  {made.has(r.id) && <span className={`t-meta block font-semibold sm:hidden ${t.text}`}>{madeLabel(r.id)}</span>}
                </span>
                <span className="flex shrink-0 flex-wrap items-center justify-end gap-1">
                  {made.has(r.id) && <span className={`t-meta hidden rounded-full px-2 py-0.5 font-semibold sm:inline ${t.icon}`}>{madeLabel(r.id)}</span>}
                  {r.provisional && <span className="t-meta rounded-full border border-slate-200 bg-white px-2 py-0.5 font-semibold text-amber-800">임시등록</span>}
                  <span className={`t-meta rounded-full border px-2 py-0.5 ${r.group === 'trial' ? `${t.line} ${t.soft} ${t.text}` : 'border-slate-200 text-slate-600'}`}>{r.kindLabel ?? GROUP_LABEL[r.group]}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {/* D-627 다섯 줄 + [n곳 더 보기](누를 때마다 열 줄씩 · 60곳까지) */}
      {!loading && list.length > shownN && shownN < LIST_MAX && (
        <button type="button" onClick={() => setShownN((n) => n + LIST_STEP)} className="tap t-sub -mt-1 inline-flex min-h-11 items-center gap-1 self-start rounded-(--radius-control) px-2 font-semibold text-brand-700 hover:bg-slate-50" data-testid={`${testPrefix}-show-more`}>
          {Math.min(list.length, LIST_MAX) - shownN}곳 더 보기 <ChevronDown aria-hidden="true" className="size-4" />
        </button>
      )}
      {/* D-236: 60곳에서 말없이 잘렸다 */}
      {!loading && list.length > LIST_MAX && shownN >= LIST_MAX && (
        <p className="t-meta break-keep text-slate-500" data-testid={`${testPrefix}-more`}>
          {list.length - LIST_MAX}곳 더 있어요 — 위 찾기 칸에 이름을 적어 찾으세요.
        </p>
      )}

      {form && <TrialForm initial={form} busy={saving} onClose={() => setForm(null)} onSave={(p) => void saveTrial(p)} />}
    </section>
  )
}
