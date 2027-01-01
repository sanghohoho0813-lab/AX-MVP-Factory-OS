/**
 * 연구소 사후관리 도구 (LabCare) — 기업부설연구소 OS 의 규칙을 한 글자도 바꾸지 않고 옮긴 것.
 *
 * 규칙은 `lib/` 안에 있고(원본 그대로), 이 파일은 묻고 보여 주기만 한다.
 *  · 설립 가능성 체크 · 설립서류 체크리스트 · 월간 사후관리 점검
 *  · 세액공제 예상 · 변경신고 D-day · 안내문 11종
 *
 * 점수는 내지 않는다. "인정됩니다" 라고 단정하지 않는다 — 모든 결론은 현재 입력 기준 1차 검토다.
 * 적은 값은 이 브라우저에 남는다 — 상담 중 화면을 옮겨도 다시 적지 않는다.
 */

import { useToolClient } from '../shared/toolClientContext'
import { Link, useSearchParams } from 'react-router-dom'
import { labPresetFor, presetAssumptions, presetFieldsKept, scenarioPreset, withoutPresetFields } from '../../services/scenarioPresets'
import { PresetNote } from '../shared/PresetNote'
import { clientFacts } from '../shared/clientPrefill'
import { sharedToolKey } from '../shared/toolStorage'
import { useEffect, useMemo, useState, type ReactNode, useRef } from 'react'
import { Check, Copy, RotateCcw } from 'lucide-react'
import { PageHeader } from '../../components/ui/PageHeader'
import { toolOf } from '../../config/toolRegistry'
import { ModuleAssistBar, ModuleDashboard } from '../shared/ModuleDashboard'
import { ModuleClientFocus } from '../shared/ModuleClientFocus'
import { ShortDisclaimer } from '../shared/ShortDisclaimer'
import { ModulePresets } from '../shared/ModulePresets'
import { useModuleSection } from '../shared/ModuleRoute'
import { OrigLabcare } from './orig/OrigLabcare'
import { Button } from '../../components/ui/Button'
import { HelpHeading } from '../../components/ui/fold'
import { Badge, MetricTile, Section, Surface } from '../../components/ui/primitives'
import { ToolResultAttach } from '../shared/ToolResultAttach'
import type { Client } from './types'
import { CATEGORY_RATES, formatKRW, formatManwon, getTaxCreditEstimate, rndZoneNote } from './lib/taxCredit'
import { BENEFIT_OPTIONS, composeBenefitText } from './lib/report'

/* ───────────────── 저장 ───────────────── */

const STORE = {
  assess: 'axmvp.tools.labcare.assess',
  docs: 'axmvp.tools.labcare.docs',
  check: 'axmvp.tools.labcare.check',
  tax: 'axmvp.tools.labcare.tax',
  changes: 'axmvp.tools.labcare.changes',
  templates: 'axmvp.tools.labcare.templates',
} as const

function readStore<T extends object>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    const saved = JSON.parse(raw) as Partial<T>
    return { ...fallback, ...saved }
  } catch {
    return fallback
  }
}

function usePersist(key: string, value: unknown) {
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      /* 저장 못 해도 판정은 된다 */
    }
  }, [key, value])
}

/** 복사 — 되면 잠깐 "복사됨", 안 되면 본문을 그대로 보여 손으로 긁게 한다 */
function useCopy() {
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [failedId, setFailedId] = useState<string | null>(null)
  const copy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedId(id)
      setFailedId(null)
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800)
    } catch {
      setFailedId(id)
    }
  }
  return { copiedId, failedId, copy }
}

function CopyButton({ id, text, label = '복사', copyState }: { id: string; text: string; label?: string; copyState: ReturnType<typeof useCopy> }) {
  const done = copyState.copiedId === id
  return (
    <Button size="sm" onClick={() => copyState.copy(id, text)}>
      {done ? <Check aria-hidden="true" className="size-4" /> : <Copy aria-hidden="true" className="size-4" />}
      {done ? '복사됨' : label}
    </Button>
  )
}

function CopyFallback({ id, text, copyState }: { id: string; text: string; copyState: ReturnType<typeof useCopy> }) {
  if (copyState.failedId !== id) return null
  return (
    <div className="flex flex-col gap-1">
      <p className="t-meta break-keep text-danger-700">이 브라우저에서는 자동 복사가 되지 않았습니다. 아래 글을 길게 눌러 직접 복사해 주세요.</p>
      <textarea readOnly value={text} rows={4} onFocus={(e) => e.currentTarget.select()} className={`${inputCls} t-sub`} />
    </div>
  )
}

/* ───────────────── 공용 입력 조각 ───────────────── */

const inputCls =
  'w-full rounded-(--radius-control) border border-slate-300 bg-white px-2.5 py-2 text-[0.9375rem] text-slate-900 focus:border-brand-500 focus:outline-none'

function ChoiceGroup<T extends string>({
  label,
  value,
  options,
  onChange,
  hint,
  labelOf,
}: {
  label: string
  value: T | ''
  options: readonly T[]
  onChange: (v: T) => void
  hint?: string
  labelOf?: (v: T) => string
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="t-sub font-medium text-slate-600">{label}</legend>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {options.map((o) => {
          const on = o === value
          return (
            <button
              key={o}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(o)}
              className={`tap rounded-(--radius-control) border px-3 py-2 t-sub font-medium break-keep transition-colors ${
                on ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {labelOf ? labelOf(o) : o}
            </button>
          )
        })}
      </div>
      {hint && <p className="t-meta mt-1 break-keep text-slate-400">{hint}</p>}
    </fieldset>
  )
}

function NumField({ label, value, onChange, unit, hint, step = 1, min = 0 }: { label: string; value: number | ''; onChange: (v: number | '') => void; unit?: string; hint?: string; step?: number; min?: number }) {
  return (
    <label className="block min-w-0">
      <span className="t-sub font-medium text-slate-600">{label}</span>
      <span className="mt-1 flex items-center gap-1.5">
        <input
          type="number"
          inputMode="decimal"
          min={min}
          step={step}
          aria-label={label}
          value={value}
          onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))}
          className={`${inputCls} text-right tabular-nums`}
        />
        {unit && <span className="t-sub shrink-0 text-slate-500">{unit}</span>}
      </span>
      {hint && <span className="t-meta mt-0.5 block break-keep text-slate-400">{hint}</span>}
    </label>
  )
}

function Bullets({ items, tone = 'neutral' }: { items: string[]; tone?: 'neutral' | 'muted' }) {
  if (items.length === 0) return null
  return (
    <ul className={`flex flex-col gap-1.5 ${tone === 'muted' ? 't-sub text-slate-500' : 't-body text-slate-700'}`}>
      {items.map((t) => (
        <li key={t} className="flex gap-2 break-keep">
          <span aria-hidden="true" className="mt-[0.55em] size-1.5 shrink-0 rounded-full bg-slate-300" />
          <span>{t}</span>
        </li>
      ))}
    </ul>
  )
}

function CardTitle({ children, badge }: { children: ReactNode; badge?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <HelpHeading as="h3" tight className="t-card font-bold break-keep text-slate-900">
        {children}
      </HelpHeading>
      {badge}
    </div>
  )
}

const DISCLAIMER =
  '이 화면의 결론은 현재 입력 기준 1차 검토입니다. 인정 여부는 신고 기관(KOITA) 의 심사와 증빙자료로 결정되며, 세액공제·감면은 세무 대리인의 최종 검토가 필요합니다. 모든 기록은 실제 활동에 기반해야 하며 허위 작성은 금지됩니다.'

/* ───────────────── 색 매핑 (판정 → OS 색) ───────────────── */

/* ───────────────── 탭 ───────────────── */

/** 목차에서 고른 화면 → 이 자리에 선다. 목차 자체는 `toolRegistry` 의 sections 가 정한다.
 *  세액공제만 이 OS 의 계산 화면이고(원본에는 따로 된 화면이 없었다), 나머지는 모두 원본 화면(`orig/`)이다. */
export function LabcarePage() {
  const section = useModuleSection()
  const meta = toolOf('labcare')?.sections?.find((s) => s.key === section)
  const { clientId } = useToolClient()

  if (section === 'tax') {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          title="기업부설연구소 관리"
          description={`${meta?.label ?? '세액공제'} — ${meta?.hint ?? '연구개발비 세액공제 예상'}. 상담용 1차 검토이며 세무 대리인 검토를 대신하지 않습니다.`}
        />
        <TaxTab />
        <p className="t-meta break-keep text-slate-400">{DISCLAIMER}</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {/* D-96: 모듈 이름은 왼쪽 목차 머리에 이미 있다 — 화면에는 숨기고 읽기 도구용으로만 둔다(고용지원금과 같게) */}
      <p className="sr-only" data-testid="lab-module-eyebrow">기업부설연구소 관리</p>
      {section === 'dashboard' ? (
        <>
          {/* D-354 업체로 열었으면 맨 위에 이 업체의 연구소 판정 · 더 필요한 것 · 다음 단추 */}
          <ModuleClientFocus toolKey="labcare" />
          {/* D-239: 한눈에 보기 맨 위 — 고객 전체의 연구소 판정을 AI 가 한 번에 */}
          <ModuleAssistBar toolKey="labcare" />
          {/* MOD-1 상황 예시 — 원래 대시보드가 길어 맨 위에(누르면 고른 업체 숫자로 세액공제) */}
          <ModulePresets module="labcare" />
          <OrigLabcare section="dashboard" />
          {/* D-357 '고객 관리 업체와 연결' 은 접힌 채 한 줄(숫자 요약) — 펼치면 예전과 같은 칸 */}
          <ModuleDashboard toolKey="labcare" assist={false} presets={false} focus={false} allTitle="고객 관리 업체와 연결" />
        </>
      ) : (
        // MOD-1 업체를 바꾸면 화면을 새로 연다 — 예전엔 설립 가능성 체크가 앞 업체 답을 그대로 들고 있다가 뒤 업체 이름으로 저장했다
        <OrigLabcare key={clientId ?? ''} section={section} />
      )}
      {/* D-627 첫 화면(한눈에 보기)은 한 줄 + ? — 결과가 나오는 화면은 전문 그대로 */}
      {section === 'dashboard' ? <ShortDisclaimer text={DISCLAIMER} /> : <p className="t-meta break-keep text-slate-400">{DISCLAIMER}</p>}
    </div>
  )
}

/* ═════════════════ ④ 세액공제 예상 ═════════════════ */

interface TaxForm {
  payroll: number | ''
  material: number | ''
  other: number | ''
  currentYearRndCost: number | ''
  category: NonNullable<Client['taxCreditCategory']>
  businessType: NonNullable<Client['businessType']>
  rate: number | ''
  /** D-136: 기업 규모 — 비우면 중소기업으로 가정(★) · 중견·대기업은 공제율 직접 입력 */
  size: '' | NonNullable<Client['taxCompanySize']>
  benefitKeys: string[]
}

const EMPTY_TAX: TaxForm = { payroll: '', material: '', other: '', currentYearRndCost: '', category: '미정', businessType: '법인사업자', rate: '', size: '', benefitKeys: [] }
const TAX_CATEGORIES: TaxForm['category'][] = ['일반 R&D', '신성장·원천기술', '국가전략기술', '미정']

function taxClientOf(f: TaxForm): Client {
  return {
    id: 'labcare-tax',
    name: '',
    industry: '',
    labType: '기업부설연구소',
    ceoName: '',
    address: '',
    certifiedDate: '',
    researcherCount: 0,
    labName: '',
    consultant: '',
    createdAt: '',
    businessType: f.businessType,
    researchersPayrollTotal: f.payroll === '' ? undefined : f.payroll,
    rndMaterialCost: f.material === '' ? undefined : f.material,
    rndOtherCost: f.other === '' ? undefined : f.other,
    currentYearRndCost: f.currentYearRndCost === '' ? undefined : f.currentYearRndCost,
    taxCreditCategory: f.category,
    estimatedTaxCreditRate: f.rate === '' ? undefined : f.rate,
    taxCompanySize: f.size === '' ? undefined : f.size,
  }
}

function TaxTab() {
  // D-126: 업체마다 따로 기억한다 — 다른 업체로 열면 그 업체 답(없으면 빈 칸)
  const { clientId } = useToolClient()
  const taxKey = clientId ? `${STORE.tax}.${clientId}` : sharedToolKey(STORE.tax)
  const readTax = (k: string) => {
    const s = readStore<TaxForm>(k, EMPTY_TAX)
    const size: TaxForm['size'] = s.size === '중소기업' || s.size === '중견기업' || s.size === '대기업' ? s.size : ''
    return { ...s, size, benefitKeys: Array.isArray(s.benefitKeys) ? s.benefitKeys : [] }
  }
  const [form, setForm] = useState<TaxForm>(() => readTax(taxKey))
  const loadedFor = useRef(taxKey)
  useEffect(() => {
    if (loadedFor.current === taxKey) return
    loadedFor.current = taxKey
    setForm(readTax(taxKey))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taxKey])
  usePersist(taxKey, form)
  // D-199 상황 예시(?preset=) — 그 상황의 연구개발비(인건비 · 재료비)를 넣는다. 사업자 구분은 업체 기록에서
  const { clientRecord } = useToolClient()
  const [params, setParams] = useSearchParams()
  const presetId = params.get('preset')
  const presetDone = useRef(false)
  // D-211: 무엇을 가정으로 넣었는지(칩) · 넣기 전 값(가정 빼기) — 사업자 구분은 업체 기록이라 가정이 아니다
  const [presetUsed, setPresetUsed] = useState<{ title: string; applied: Partial<TaxForm>; before: Partial<TaxForm>; chips: { field: string; text: string }[]; cleared: boolean } | null>(null)
  useEffect(() => {
    if (presetDone.current || !presetId || (clientId && !clientRecord)) return
    presetDone.current = true
    // D-244: 설계서에서 연구원 수(n)를 골라 왔으면 인건비를 그 사람 수로 — 예전엔 5명 설계서도 2명(8,000만원)으로 열렸다
    const found = scenarioPreset(presetId)
    const preset = found ? labPresetFor(found, Number(params.get('n'))) : null
    if (!preset || preset.module !== 'labcare' || !preset.lab) return
    const lab = preset.lab
    const bt = clientRecord ? clientFacts(clientRecord, new Date()).businessType : ''
    // D-209: 예전에 고른 공제율 · 기업 규모도 비운다 — 남아 있으면 카드(약 2,000만원)와 계산기 숫자가 달랐다
    const applied: Partial<TaxForm> = { payroll: lab.payroll, material: lab.material, other: lab.other, currentYearRndCost: '', category: lab.category, rate: '', size: '' }
    const before: Partial<TaxForm> = { payroll: form.payroll, material: form.material, other: form.other, currentYearRndCost: form.currentYearRndCost, category: form.category, rate: form.rate, size: form.size }
    setForm((f) => ({ ...f, ...applied, ...(bt ? { businessType: bt === 'individual' ? '개인사업자' : '법인사업자' } : {}) }))
    setPresetUsed({ title: preset.title, applied, before, chips: presetAssumptions(preset), cleared: false })
    const next = new URLSearchParams(params)
    next.delete('preset')
    next.delete('n')
    setParams(next, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetId, clientRecord, clientId])
  // 칸을 직접 고치면 그 칸의 가정 칩은 사라진다(이제 대표 값)
  const presetKept = presetUsed ? new Set<string>(presetFieldsKept(form, presetUsed.applied).map(String)) : null
  const presetKeptChips = presetUsed && presetKept ? presetUsed.chips.filter((c) => !c.field || presetKept.has(c.field)).map((c) => c.text) : []
  const copyState = useCopy()
  const set = <K extends keyof TaxForm>(k: K, v: TaxForm[K]) => setForm((f) => ({ ...f, [k]: v }))
  const toggleBenefit = (key: string) => setForm((f) => ({ ...f, benefitKeys: f.benefitKeys.includes(key) ? f.benefitKeys.filter((k) => k !== key) : [...f.benefitKeys, key] }))

  const est = useMemo(() => getTaxCreditEstimate(taxClientOf(form)), [form])
  // D-1077 지방 회사면 2027년 과세연도부터의 지역 비율 한 줄(직접 넣은 공제율 · 중견 · 대기업이면 그 표가 아니라 말하지 않는다)
  const zoneNote = clientRecord && form.rate === '' && form.size !== '중견기업' && form.size !== '대기업' ? rndZoneNote(clientFacts(clientRecord, new Date()).address, form.category) : ''
  const assumptions = zoneNote ? [zoneNote, ...est.assumptions] : est.assumptions
  const benefitText = composeBenefitText(form.benefitKeys)
  const summaryText = [
    `[연구개발비 세액공제 예상] ${est.category} · ${est.taxType} · 적용률 ${est.rate}% (예시)${est.sizeAssumed ? ' · ★ 중소기업 기준' : ''}`,
    `당해연도 연구개발비 ${formatKRW(est.totalRnd)} → 연간 예상 ${formatKRW(est.annual)} (월 ${formatManwon(est.monthly)} · 일 ${formatManwon(est.daily)})`,
    ...assumptions.map((a) => `- ${a}`),
    ...(benefitText ? ['', '추가 검토 가능 영역', benefitText] : []),
    '',
    '※ 예상치입니다. 실제 공제 여부와 금액은 연구개발비 범위·구분경리·세무조정에 따라 달라지며 세무 대리인 검토가 필요합니다.',
  ].join('\n')

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <Surface className="flex flex-col gap-4">
        {presetUsed && (
          <PresetNote
            testId="lab-preset-note"
            title={presetUsed.title}
            done="이 상황의 연구개발비를 넣어 바로 계산했어요(칸을 바꾸면 다시 계산)"
            chips={presetKeptChips}
            cleared={presetUsed.cleared}
            clearedText="연구개발비 칸을 상황 예시 전 값으로 돌렸어요(직접 고친 칸은 그대로)."
            onClear={() => {
              setForm((f) => withoutPresetFields(f, presetUsed.applied, presetUsed.before))
              setPresetUsed({ ...presetUsed, cleared: true })
            }}
          />
        )}
        <CardTitle>연구개발비 입력 (연간 · 원)</CardTitle>
        <NumField label="연구전담요원 인건비 합계" value={form.payroll} onChange={(v) => set('payroll', v)} unit="원" step={100000} />
        <NumField label="연구 재료비·시약·부품비" value={form.material} onChange={(v) => set('material', v)} unit="원" step={100000} />
        <NumField label="기타 연구개발비" value={form.other} onChange={(v) => set('other', v)} unit="원" step={100000} />
        <NumField label="당해연도 연구개발비 합계 (직접 입력 시 위 세 칸 대신 씀)" value={form.currentYearRndCost} onChange={(v) => set('currentYearRndCost', v)} unit="원" step={100000} />
        <ChoiceGroup label="공제 유형" value={form.category} options={TAX_CATEGORIES} onChange={(v) => set('category', v)} labelOf={(v) => `${v} (${CATEGORY_RATES[v]}%)`} hint="유형별 예시 공제율 — 별표 해당 여부·구분경리 요건은 별도 검토" />
        <ChoiceGroup label="기업 규모" value={form.size === '' ? '모름' : form.size} options={['중소기업', '중견기업', '대기업', '모름'] as const} onChange={(v) => set('size', v === '모름' ? '' : v)} hint="모르면 중소기업 기준(★) · 중견·대기업은 공제율이 낮아 직접 넣어야 계산" />
        <ChoiceGroup label="사업자 유형" value={form.businessType} options={['법인사업자', '개인사업자'] as const} onChange={(v) => set('businessType', v)} hint="법인세 / 종합소득세 구분" />
        <NumField label="예상 공제율 직접 지정 (선택)" value={form.rate} onChange={(v) => set('rate', v)} unit="%" hint="비우면 공제 유형 기본값 (0~100)" />
        <Button variant="ghost" size="sm" onClick={() => setForm(EMPTY_TAX)} className="self-start">
          <RotateCcw aria-hidden="true" className="size-4" /> 다시 입력
        </Button>
      </Surface>

      <div className="flex min-w-0 flex-col gap-4" aria-live="polite">
        {!est.available ? (
          <Surface className="flex flex-col items-center justify-center gap-2 p-8 text-center">
            <span className="t-card font-bold text-slate-700">{est.totalRnd > 0 ? '공제율을 정해야 계산합니다' : '연구개발비를 적으면 예상 절세 규모가 나옵니다'}</span>
            <span className="t-sub break-keep text-slate-500">인건비·재료비·기타 중 하나만 있어도 계산합니다. 확정 금액이 아닌 검토용 예상치입니다.</span>
            {est.warnings.map((w) => (
              <span key={w} className="t-sub break-keep font-semibold text-amber-700" data-testid="lab-tax-warning">{w}</span>
            ))}
          </Surface>
        ) : (
          <>
            <Surface edge="brand" showEdge className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="t-meta font-medium text-slate-500">요건 충족 시 예상</span>
                <Badge tone="brand">{est.category}</Badge>
                <Badge>{est.taxType}</Badge>
                <Badge>적용률 {est.rate}%</Badge>
                {est.sizeAssumed && <Badge tone="warning">★ 중소기업 기준</Badge>}
              </div>
              <p className="t-card font-bold break-keep text-slate-900">연간 약 {formatManwon(est.annual)} 절세 검토 가능성</p>
              <p className="t-sub break-keep text-slate-600">당해연도 연구개발비 {formatKRW(est.totalRnd)} × {est.rate}% — 실제 적용은 연구개발비 범위·구분경리·세무조정에 따라 달라집니다. 그해 낼 세금보다 많이 공제받을 수는 없습니다.{' '}
                <Link to="/tools/tax?m=basis&s=rnd" className="font-semibold text-brand-800 underline underline-offset-2" data-testid="lab-tax-basis">
                  공제율 기준표
                </Link>
              </p>
              {est.warnings.map((w) => (
                <p key={w} className="t-sub break-keep font-semibold text-amber-700" data-testid="lab-tax-warning">⚠ {w}</p>
              ))}
              <div className="mt-1 flex flex-wrap gap-2">
                <ToolResultAttach toolKey="labcare" title="세액공제 예상" verdict={null} verdictLabel={`연간 약 ${formatManwon(est.annual)}`} summary={summaryText} data={{ kind: 'tax', form, estimate: est }} />
              </div>
            </Surface>
            <div className="grid grid-cols-3 gap-2.5">
              <MetricTile label="연간" value={formatManwon(est.annual)} hint={formatKRW(est.annual)} />
              <MetricTile label="월 환산" value={formatManwon(est.monthly)} hint={formatKRW(est.monthly)} />
              <MetricTile label="일 환산" value={formatManwon(est.daily)} hint={formatKRW(est.daily)} />
            </div>
            <Surface padded={false}>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[20rem] text-left">
                  <tbody className="divide-y divide-slate-100">
                    {(
                      [
                        ['인건비', est.payroll],
                        ['재료비', est.material],
                        ['기타', est.other],
                        ['당해연도 연구개발비 합계', est.totalRnd],
                      ] as const
                    ).map(([k, v]) => (
                      <tr key={k}>
                        <th scope="row" className="t-sub px-4 py-2.5 font-medium break-keep text-slate-600">{k}</th>
                        <td className="t-sub px-4 py-2.5 text-right tabular-nums text-slate-900">{formatKRW(v)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Surface>
            <Section title="적용 가정">
              <Surface>
                <Bullets items={assumptions} tone="muted" />
              </Surface>
            </Section>
          </>
        )}

        <Section title="추가 혜택 검토 빌더">
          <Surface className="flex flex-col gap-3">
            <p className="t-sub break-keep text-slate-500">리포트에 덧붙일 검토 영역을 고르면 문장이 만들어집니다. '검토 가능성' 톤을 유지합니다.</p>
            <div className="flex flex-wrap gap-1.5">
              {BENEFIT_OPTIONS.map((o) => {
                const on = form.benefitKeys.includes(o.key)
                return (
                  <button
                    key={o.key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleBenefit(o.key)}
                    className={`tap rounded-(--radius-control) border px-3 py-2 t-sub font-medium break-keep ${
                      on ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {on && <Check aria-hidden="true" className="mr-1 inline size-3.5" />}
                    {o.label}
                  </button>
                )
              })}
            </div>
            {benefitText ? (
              <>
                <pre className="t-sub whitespace-pre-wrap break-keep rounded-(--radius-control) bg-slate-50 p-3 text-slate-700">{benefitText}</pre>
                <div className="flex flex-wrap gap-2">
                  <CopyButton id="benefit" text={benefitText} label="문장 복사" copyState={copyState} />
                </div>
                <CopyFallback id="benefit" text={benefitText} copyState={copyState} />
              </>
            ) : (
              <p className="t-meta text-slate-400">아직 고른 항목이 없습니다.</p>
            )}
          </Surface>
        </Section>
      </div>
    </div>
  )
}

