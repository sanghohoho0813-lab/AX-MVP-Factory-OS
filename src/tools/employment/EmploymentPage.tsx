/**
 * 고용지원금 매니저 — 원본 고용지원금 매니저 Pro(git-test-kind-cori)를 옮긴 것.
 *
 * D-93 부터 화면은 원본 SubsidyApp.jsx 를 그대로 쓴다(`orig/`) — 대시보드 · 업체 관리 · 진행 보드 ·
 * 채용 진단 · 급여 계산기 · 수령액 시뮬레이터 · 지원금 관리 · 설정. 원본 안에서 화면을 옮기면 주소가 따라 바뀐다.
 * 업체는 고객 운영 하나뿐이다 — 업체를 추가할 때 고객 운영 업체를 고른다(orig/store.ts).
 *
 * 이 파일에 남은 두 화면(회차 일정 · 4대보험 명부 진단)은 이 OS 에서 더한 것이다 —
 * 업체 서류함 파일로 바로 돌리고, 결과를 업체 기록·달력에 붙인다. 명부에 붙여 넣은 글자는 남기지 않는다.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { AlertTriangle, Check, Copy, FolderOpen, RotateCcw, Upload } from 'lucide-react'
import { PageHeader } from '../../components/ui/PageHeader'
import { toolOf } from '../../config/toolRegistry'
import { ModuleAssistBar, ModuleDashboard } from '../shared/ModuleDashboard'
import { ModuleClientFocus } from '../shared/ModuleClientFocus'
import { ModulePresets } from '../shared/ModulePresets'
import { ShortDisclaimer } from '../shared/ShortDisclaimer'
import { useModuleSection } from '../shared/ModuleRoute'
import { EmploymentOrig } from './orig/EmploymentOrig'
import { Button } from '../../components/ui/Button'
import { Badge, Disclosure, MetricTile, Section, Surface, type Tone } from '../../components/ui/primitives'
import { ToolResultAttach } from '../shared/ToolResultAttach'
import { usePrefillFromClient } from '../shared/usePrefill'
import { ClientsMissed } from '../shared/ClientsMissed'
import { useToolClient } from '../shared/toolClientContext'
import { sharedToolKey } from '../shared/toolStorage'
import { fetchClientDocFile, hasDocFile } from '../shared/clientDocFile'
import { PrefillNote } from '../shared/PrefillNote'
import { FactSendButton } from '../shared/FactSendButton'
import { DEFAULT_PROGRAMS, PROGRAM_LIST, ROUNDS_CHECK_NOTE, roundsMismatch, roundsSum } from './lib/programs'
import { fD, fDFull } from './lib/dates'
import { fMan, fProgramAmt } from './lib/format'
import { wonOf } from '../../lib/format'
import { coverSchedule, leaveSchedule, roundSchedule, type RoundKind } from './lib/schedule'
import { COVER_END_HINT, COVER_END_LABEL, COVER_PAY_LABEL, coverDateRule, coverPayRead, isCoverProgram, smallOf } from './lib/coverRounds'
import { isLeaveProgram, leaveCapText, leaveDateRule, leaveSpan, LEAVE_END_LABEL, LEAVE_WORD, spanText } from './lib/leaveRounds'
import { claimRuleOf, sourceLine } from './lib/claimRules'
import { leaveReturnDeadline, roundDeadlines } from './lib/toolDeadlines'
import { notYetRegistered, youthEmployeeRecord, youthEnrollDeadlines, youthEnrollItems, type YouthEnrollItem } from './lib/rosterEnroll'
import { listRows, saveRow } from '../../services/moduleData'
import { findUnclaimed, unclaimedDeadlines, unclaimedForRecord, type RegisteredEmp } from './lib/unclaimed'
import { UnclaimedPanel, type UnclaimedRegState } from './UnclaimedPanel'
import { youthRegionOf } from './lib/youthRegion'
import { buildRetirePlan, companyRetireOf, retireConsultDeadline, retireForRecord, unclaimedRetireAge } from './lib/retirePlan'
import { RetirePlanPanel } from './RetirePlanPanel'
import { employeeRowData, toOrigEmployee } from './orig/store'
import type { ClientOpsRecord, ToolDeadline } from '../../types/clientOps'
import { placeOf } from '../../services/grants/grantMatch'
import { customFactValue } from '../../services/customerFacts'
import { continuingOf } from '../../services/workRules'
import {
  analyzeRoster,
  buildCopyText,
  CONFIDENCE_META,
  creditYears,
  defaultTaxUnits,
  EMP_DOC_CHECKLIST,
  estimateSubsidyTotal,
  estimateTaxCredit,
  formatWon,
  LEVELS,
  parseRosterFile,
  parseRosterText,
  headText,
  rosterHeadcount,
  rosterStaleness,
  SUBSIDY_ESTIMATE_NOTE,
  TAX_CHECKLIST,
  type LevelKey,
  type RegionType,
  type RosterAnalysis,
  type RosterEmployee,
  type RosterHeadcount,
  type RosterMeta,
  type SizeType,
} from './lib/payrollDiagnosis'
import { ClientPickerOptions } from '../../components/ops/ClientPickerOptions'
import { HintTip } from '../../components/ui/fold'

const STORAGE_PREFIX = 'axmvp.tools.employment.'

/** D-126: 업체마다 따로 기억한다(업체 없이 열면 공용 칸) */
const keyFor = (tab: string, clientId: string | null | undefined) => (clientId ? `${STORAGE_PREFIX}${tab}.${clientId}` : sharedToolKey(STORAGE_PREFIX + tab))

function loadStored<T>(tab: string, fallback: T, clientId?: string | null): T {
  try {
    const raw = localStorage.getItem(keyFor(tab, clientId))
    if (!raw) return fallback
    return { ...fallback, ...(JSON.parse(raw) as Partial<T>) }
  } catch {
    return fallback
  }
}

function useStored<T extends object>(tab: string, fallback: T) {
  const { clientId } = useToolClient()
  const [value, setValue] = useState<T>(() => loadStored(tab, fallback, clientId))
  const loadedFor = useRef<string | null | undefined>(clientId)
  useEffect(() => {
    if (loadedFor.current === clientId) return
    loadedFor.current = clientId
    setValue(loadStored(tab, fallback, clientId))
    // fallback 은 고정 상수 — 업체가 바뀔 때만 다시 읽는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId, tab])
  useEffect(() => {
    if (loadedFor.current !== clientId) return
    try {
      localStorage.setItem(keyFor(tab, clientId), JSON.stringify(value))
    } catch {
      /* 저장 못 해도 계산은 된다 */
    }
  }, [tab, value, clientId])
  return [value, setValue] as const
}

const inputCls =
  'w-full rounded-(--radius-control) border border-slate-300 bg-white px-2.5 py-2 text-[0.9375rem] text-slate-900 focus:border-brand-500 focus:outline-none'

const DISCLAIMER = '이 화면의 결과는 규칙표 기준 1차 검토이며 확정이 아닙니다. 실제 신청 전 최신 공고와 운영기관 안내를 확인하고, 세액공제는 세무 대리인의 검토를 받으세요.'

/* ------------------------------------------------------------------ */
/* 공용 조각                                                            */
/* ------------------------------------------------------------------ */

interface Option<T extends string> {
  value: T
  label: string
}

function ChoiceGroup<T extends string>({ label, value, options, onChange, hint }: { label: string; value: T | ''; options: readonly Option<T>[]; onChange: (v: T) => void; hint?: string }) {
  return (
    <fieldset className="min-w-0">
      <legend className="t-sub font-medium text-slate-600">{label}</legend>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {options.map((o) => {
          const on = o.value === value
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(o.value)}
              className={`tap rounded-(--radius-control) border px-3 py-2 t-sub font-medium break-keep transition-colors ${
                on ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {o.label}
            </button>
          )
        })}
      </div>
      {hint && <p className="t-meta mt-1 text-slate-400">{hint}</p>}
    </fieldset>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="t-sub font-medium text-slate-600">{label}</span>
      <span className="mt-1 block">{children}</span>
      {hint && <span className="t-meta mt-0.5 block text-slate-400">{hint}</span>}
    </label>
  )
}

function NumberField({ label, value, onChange, hint, unit, placeholder, decimal }: { label: string; value: string; onChange: (v: string) => void; hint?: string; unit?: string; placeholder?: string; decimal?: boolean }) {
  return (
    <Field label={label} hint={hint}>
      <span className="flex items-center gap-1.5">
        <input type="number" inputMode={decimal ? 'decimal' : 'numeric'} step={decimal ? 0.01 : undefined} min={0} aria-label={label} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={`${inputCls} text-right tabular-nums`} />
        {unit && <span className="t-sub shrink-0 text-slate-500">{unit}</span>}
      </span>
    </Field>
  )
}

function Bullets({ items, tone = 'neutral' }: { items: readonly string[]; tone?: 'neutral' | 'muted' }) {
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

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      /* 복사 못 하면 미리보기에서 손으로 긁는다 */
    }
  }
  return (
    <Button size="sm" onClick={copy}>
      {copied ? <Check aria-hidden="true" className="size-4" /> : <Copy aria-hidden="true" className="size-4" />}
      {copied ? '복사됨' : '요약 복사'}
    </Button>
  )
}

/* ------------------------------------------------------------------ */
/* 화면 뼈대                                                            */
/* ------------------------------------------------------------------ */

/** 이 OS 목차 키 ↔ 원본 화면 키 (D-93) */
const TO_VIEW: Record<string, string> = { companies: 'company', board: 'kanban' }
const TO_SECTION: Record<string, string> = { company: 'companies', kanban: 'board' }
/** 원본 화면으로 서는 목차 — 회차 일정 · 4대보험 명부 진단은 이 OS 에서 더한 화면이다 */
const ORIG_SECTIONS = new Set(['dashboard', 'companies', 'board', 'diagnosis', 'wage', 'simulator', 'programs', 'settings'])

/** 목차에서 고른 화면 → 이 자리에 선다. 목차 자체는 `toolRegistry` 의 sections 가 정한다. */
export function EmploymentPage() {
  const section = useModuleSection()
  const meta = toolOf('employment')?.sections?.find((s) => s.key === section)
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const { clientId } = useToolClient()
  const here = useRef({ section, search: location.search })
  here.current = { section, search: location.search }
  const pending = useRef<{ view?: string; company?: string | null } | null>(null)

  // 원본이 화면·업체를 옮기면 주소를 바꾼다. 원본은 한 번에 두 번(업체 → 화면) 부르므로 모아서 한 번에
  const onNav = useCallback(
    (next: { view?: string; company?: string | null }) => {
      const queued = pending.current !== null
      pending.current = { ...(pending.current ?? {}), ...next }
      if (queued) return
      queueMicrotask(() => {
        const p = pending.current ?? {}
        pending.current = null
        const cur = here.current
        const view = p.view ?? TO_VIEW[cur.section] ?? cur.section
        const target = TO_SECTION[view] ?? (toolOf('employment')?.sections?.some((s) => s.key === view) ? view : 'dashboard')
        const qs = new URLSearchParams(cur.search)
        const company = 'company' in p ? p.company : qs.get('cid')
        if (company && target === 'companies') qs.set('cid', company)
        else qs.delete('cid')
        const q = qs.toString()
        void navigate(`/tools/employment/${target}${q ? `?${q}` : ''}`)
      })
    },
    [navigate],
  )

  if (ORIG_SECTIONS.has(section)) {
    // 업체에서 열었으면(?client=) 그 업체 화면으로
    const cid = params.get('cid') ?? (section === 'companies' ? clientId : null)
    return (
      <div className="flex flex-col gap-4">
        {/* D-94: 위 OS 모듈 머리줄이 이미 이름을 보여 준다 — 화면에는 숨기고 읽기 도구용 제목으로만 둔다 */}
        <h1 className="sr-only" data-testid="emp-module-eyebrow">
          고용지원금 관리
        </h1>
        {/* D-239: 한눈에 보기 맨 위 — 명부가 있는 업체 전체의 지원금을 AI 가 한 번에(원래 대시보드가 길어 아래에 두면 안 보인다) */}
        {/* D-354 업체로 열었으면 맨 위에 이 업체의 고용지원금 판정 · 더 필요한 것 · 다음 단추 */}
        {section === 'dashboard' && <ModuleClientFocus toolKey="employment" />}
        {section === 'dashboard' && <ModuleAssistBar toolKey="employment" />}
        {/* MOD-1 상황 예시 — 원래 대시보드가 길어 맨 위에(누르면 고른 업체 숫자로 채용 진단) */}
        {section === 'dashboard' && <ModulePresets module="employment" />}
        <EmploymentOrig view={TO_VIEW[section] ?? section} companyId={cid} onNav={onNav} focusClient={clientId} />
        {section === 'dashboard' && (
          // D-357 '고객 관리 업체와 연결' 은 접힌 채 한 줄(숫자 요약) — 펼치면 예전과 같은 칸
          <ModuleDashboard toolKey="employment" assist={false} presets={false} focus={false} allTitle="고객 관리 업체와 연결" />
        )}
        {/* D-627 첫 화면(한눈에 보기)은 한 줄 + ? — 결과가 나오는 화면은 전문 그대로 */}
        {section === 'dashboard' ? <ShortDisclaimer text={DISCLAIMER} /> : <p className="t-meta break-keep text-slate-400">{DISCLAIMER}</p>}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="고용지원금 관리"
        description={`${meta?.label ?? ''} — ${meta?.hint ?? ''}. 상담용 1차 검토이며 운영기관 심사와 세무 대리인 검토를 대신하지 않습니다.`}
      />
      {section === 'schedule' && <ScheduleTab />}
      {section === 'roster' && <RosterTab />}
      <p className="t-meta break-keep text-slate-400">{DISCLAIMER}</p>
    </div>
  )
}

/* ═════════════════ ② 회차 일정 ═════════════════ */

interface ScheduleForm {
  programId: string
  startDate: string
  paid: boolean[]
  /** D-982 육아휴직 · 단축 끝나는 날(마지막 날) — 넣으면 회차 · 금액 · 신청기한을 실제 기간으로 · D-1005 대체인력 · 업무분담은 휴직(단축) 끝나는 날 */
  endDate?: string
  /** D-1005 대체인력 · 업무분담 — 회사 규모(피보험자 30인 미만 'small' · 이상 'large' · 안 고름 '') */
  size?: '' | 'small' | 'large'
  /** D-1005 실제로 준 대체인력 월 임금 · 월 업무분담 수당(원 · 글자 그대로 — 비우면 월 최대로) */
  pay?: string
  /** D-1005 대체인력 — 육아휴직 복직 뒤 1개월 인수인계도 했는가 */
  handover?: boolean
}

const EMPTY_SCHEDULE: ScheduleForm = { programId: 'youth_jump', startDate: '', paid: [] }

/** 신청기한 칸 — 회차 마감이 지났고 최종 기한이 남았으면 그 최종 기한을 보인다 */
function claimCell(r: { claimBy: string; claimDday: number | null; expiresOn: string }): string {
  if (r.claimDday !== null && r.claimDday < 0 && r.expiresOn && r.expiresOn > r.claimBy) return `최종 ${fD(r.expiresOn)}까지`
  return `${fD(r.claimBy)}까지`
}

const KIND_TONE: Record<RoundKind, Tone> = { '지급 완료': 'success', '신청 지연': 'danger', '신청 임박': 'warning', '신청 예정': 'neutral', '기한 만료': 'neutral' }

function ScheduleTab() {
  const [form, setForm] = useStored<ScheduleForm>('schedule', EMPTY_SCHEDULE)
  const [today] = useState(() => new Date())
  const program = DEFAULT_PROGRAMS[form.programId] ?? DEFAULT_PROGRAMS.youth_jump
  // 이 화면의 날짜 칸은 그 지원금의 기준일이다(칸 이름에 적는다) — 전환일 · 계속고용 시작일이 기준인 지원금도 기한을 센다
  const example = useMemo(() => roundSchedule(form.startDate, program, today, form.paid, { exactBase: true }), [form.startDate, program, today, form.paid])
  // D-982 육아휴직 · 단축은 끝날을 넣으면 그 기간으로 센 회차(나머지 절반 · 신청기한까지) — 비우면 규칙표 12개월 예시 그대로
  const leaveId = isLeaveProgram(program.id) ? program.id : null
  // D-1005 대체인력 · 업무분담도 휴직(단축) 끝나는 날 · 규모를 넣으면 그 기간으로 센 회차(3개월마다 전액 · 신청기한까지) — 규모를 안 고르면 규칙표 예시 그대로
  const coverId = isCoverProgram(program.id) ? program.id : null
  const endDate = leaveId || coverId ? (form.endDate ?? '') : ''
  const leave = useMemo(() => (leaveId && form.startDate && endDate ? leaveSchedule(leaveId, form.startDate, endDate, today, form.paid) : null), [leaveId, form.startDate, endDate, today, form.paid])
  const small = coverId ? smallOf(form.size) : null
  // '250만 · 1,500,000.00' 처럼 적어도 원으로(숫자만 남기면 250만이 250원 · 소수점이 100배가 된다 — D-149 와 같은 읽기)
  // 만 원 아래('250')는 원으로 읽으면 한 달 몫이 200원이 된다 — 버리고 월 최대로 센 뒤 한 줄 알린다(원본 화면 등록 창과 같은 coverPayRead)
  const payRead = coverId ? coverPayRead(wonOf(form.pay ?? '')) : { pay: null, tiny: null }
  const payWon = payRead.pay
  const handover = coverId === 'replace_worker' && !!form.handover
  const cover = useMemo(
    () => (coverId && form.startDate && endDate ? coverSchedule(coverId, form.startDate, endDate, { small, pay: payWon, handover }, today, form.paid) : null),
    [coverId, form.startDate, endDate, small, payWon, handover, today, form.paid],
  )
  const leavePlan = leave?.plan ?? null
  const coverPlan = cover?.plan ?? null
  const plan = leavePlan ?? coverPlan
  const sch = leave?.schedule ?? cover?.schedule ?? example
  // 끝날이 시작일보다 앞(날짜가 맞지 않음) — 규모를 안 고른 것과 가른다
  const endBad = !!((leaveId || coverId) && form.startDate && endDate && !leaveSpan(form.startDate, endDate))
  // 끝날은 맞는데 규모를 안 골랐다 — 예시 회차를 보이지 않는다(같은 제목으로 붙이면 먼저 붙인 실제 기한이 예시로 덮인다)
  const coverNoSize = !!(coverId && form.startDate && endDate && !endBad && small === null)
  const baseRule = claimRuleOf(program.id)
  // D-981 회차를 세는 날 — 신청기한 기준일(계속고용 · 전환 등) 아니면 규칙표의 회차 기준(육아휴직 · 단축 · 대체인력 · 업무분담은 그 시작일)
  const baseName = baseRule && !baseRule.baseIsHire && baseRule.claim.length ? baseRule.baseLabel : (program.roundBase ?? '')
  const baseShort = baseName || '입사일'
  // 붙이는 결과 제목은 예전 꼴 그대로(같은 제목이어야 다시 붙일 때 예전 회차 기한이 내려간다) — 요약 · 기한 이름만 육아 넷의 시작일 이름으로
  const roundName = program.roundBase ?? ''
  const rowCount = sch.rows.length
  const togglePaid = (i: number) =>
    setForm((f) => {
      const paid = Array.from({ length: rowCount }, (_, idx) => !!f.paid[idx])
      paid[i] = !paid[i]
      return { ...f, paid }
    })
  // 다른 지원금 · 다른 끝날이면 다른 회차표다 — 앞의 '받음' 표시를 넘기지 않는다
  const pickProgram = (id: string) => setForm((f) => ({ ...f, programId: id, paid: [], endDate: '', pay: '', handover: false }))

  const summary = form.startDate
    ? [
        coverPlan
          ? `${program.name} 회차 일정 (${roundName} ${fDFull(form.startDate)} · ${COVER_END_LABEL[coverPlan.programId]} ${fDFull(coverPlan.span.end)} · ${spanText(coverPlan.span.months, coverPlan.span.restDays)} · ${small ? '30인 미만' : '30인 이상'} · 월 ${fMan(coverPlan.monthly)}${coverPlan.basis === 'cap' ? '(월 최대 — 준 돈 모름)' : ''})`
          : `${program.name} 회차 일정 (${roundName || '입사일'} ${fDFull(form.startDate)}${plan ? ` ~ ${fDFull(plan.span.end)} · ${spanText(plan.span.months, plan.span.restDays)}` : ''})`,
        ...sch.rows.map((r) => `· ${r.label}: ${fD(r.date)} ${r.ddayLabel} · ${fMan(r.amount)} · ${r.kind}${r.claimBy && !r.isPaid ? ` · ${claimCell(r)}` : ''}`),
        ...(plan?.hold ? [] : [`총 ${fMan(sch.total)} · 받은 ${fMan(sch.received)} · 남은 ${fMan(sch.remaining)}${leavePlan?.capped ? ` (${leaveCapText(leavePlan.programId)})` : ''}`]),
        ...(!plan && roundsMismatch(program) ? [`${ROUNDS_CHECK_NOTE} (규칙표 총액 ${fMan(program.totalAmount)})`] : []),
        // D-981 육아휴직 · 단축은 끝날을 넣지 않으면 12개월 예시 회차 — 나머지 절반 날짜는 끝난 날에 따라 달라진다
        ...(leaveId && !plan ? ['※ 회차는 12개월 예시 — 끝나는 날을 넣으면 그 기간으로 다시 셉니다'] : []),
        ...(coverId && !plan ? ['※ 회차는 한 달 예시 — 끝나는 날 · 회사 규모를 넣으면 그 기간으로 다시 셉니다'] : []),
        ...(plan ? plan.notes.map((n) => `※ ${n}`) : []),
        `신청: ${program.applyUrl}`,
      ].join('\n')
    : ''

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <Surface className="flex flex-col gap-5 p-4 sm:p-5">
        <Field label="① 지원금">
          <select aria-label="지원금" value={form.programId} onChange={(e) => pickProgram(e.target.value)} className={inputCls}>
            {PROGRAM_LIST.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} — {fProgramAmt(p)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={baseName ? `② ${baseName}` : '② 입사일 (또는 전환·휴직 시작일)'} hint={baseName ? `이 지원금은 입사일이 아니라 ${baseName}부터 셉니다` : '회차마다 입사일 + n개월이 신청 가능일입니다'}>
          {/* D-211: 입사일이 바뀌면 다른 직원(또는 다른 회차표)이다 — 앞 사람의 '받음' 표시를 넘기지 않는다 */}
          <input type="date" aria-label={baseShort} value={form.startDate} onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value, paid: e.target.value === f.startDate ? f.paid : [] }))} className={inputCls} />
        </Field>
        {leaveId && (
          <Field
            label={`③ ${LEAVE_END_LABEL[leaveId]}`}
            hint={endBad ? `끝나는 날이 ${baseShort}보다 앞이에요` : endDate ? `이 ${LEAVE_WORD[leaveId]} 기간으로 회차 · 신청기한을 셉니다` : '넣으면 나머지 절반 · 신청기한까지 실제 날짜로'}
          >
            {/* 끝날이 바뀌면 회차표가 달라진다 — '받음' 표시를 넘기지 않는다 */}
            <input type="date" aria-label={LEAVE_END_LABEL[leaveId]} value={endDate} min={form.startDate || undefined} onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value, paid: e.target.value === (f.endDate ?? '') ? f.paid : [] }))} className={inputCls} />
          </Field>
        )}
        {coverId && (
          <>
            <Field
              label={`③ ${COVER_END_LABEL[coverId]}`}
              hint={endBad ? `끝나는 날이 ${baseShort}보다 앞이에요` : COVER_END_HINT[coverId]}
            >
              {/* 끝날이 바뀌면 회차표가 달라진다 — '받음' 표시를 넘기지 않는다 */}
              <input type="date" aria-label={COVER_END_LABEL[coverId]} value={endDate} min={form.startDate || undefined} onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value, paid: e.target.value === (f.endDate ?? '') ? f.paid : [] }))} className={inputCls} />
            </Field>
            <ChoiceGroup
              label="④ 회사 규모(고용보험 피보험자)"
              value={form.size ?? ''}
              options={[
                { value: 'small', label: '30인 미만' },
                { value: 'large', label: '30인 이상' },
              ]}
              // 고르기 전에는 예시 회차였다 — 그 '받음' 표시를 실제 1차로 넘기지 않는다(미만 ↔ 이상은 회차가 같아 그대로)
              onChange={(v) => setForm((f) => ({ ...f, size: v, paid: f.size ? f.paid : [] }))}
              hint={small === null ? '규모마다 월 금액이 달라요 — 고르면 실제 기간으로 셉니다' : undefined}
            />
            <Field
              label={`⑤ ${COVER_PAY_LABEL[coverId]}(선택)`}
              hint={
                payRead.tiny !== null
                  ? `${payRead.tiny.toLocaleString('ko-KR')}원으로 읽었어요 — 만 원 단위면 '250만' 처럼 적어 주세요(지금은 월 최대로 셈)`
                  : coverId === 'replace_worker'
                    ? '그 80%까지 받아요 — 비우면 월 최대로 셉니다'
                    : '준 수당까지 받아요 — 비우면 월 최대로 셉니다'
              }
            >
              <input
                type="text"
                inputMode="numeric"
                aria-label={COVER_PAY_LABEL[coverId]}
                placeholder="예: 2,500,000"
                value={form.pay ?? ''}
                onChange={(e) => setForm((f) => ({ ...f, pay: e.target.value }))}
                className={inputCls}
              />
            </Field>
            {coverId === 'replace_worker' && (
              <label className="flex min-h-10 items-center gap-2 t-sub text-slate-700">
                {/* 인수인계 회차가 생기고 없어지면 회차표가 달라진다 — '받음' 표시를 넘기지 않는다 */}
                <input type="checkbox" className="size-5 shrink-0" checked={!!form.handover} onChange={(e) => setForm((f) => ({ ...f, handover: e.target.checked, paid: f.paid.slice(0, e.target.checked ? rowCount : Math.max(0, rowCount - 1)) }))} />
                육아휴직 복직 뒤 1개월 인수인계도 했어요
              </label>
            )}
          </>
        )}
        <Surface className="flex flex-col gap-1 p-3">
          <span className="t-body font-medium text-slate-800">{program.name}</span>
          {/* D-982 끝날을 넣었으면 '회차는 12개월 예시' 문장은 맞지 않는다 — 그 문장만 빼고 보인다 */}
          <span className="t-sub break-keep text-slate-600">{plan ? program.note.replace(/\s*회차는 12개월[^.]*예시\./, '').replace(/\s*(?:총액은|회차 · 총액은)[^.]*예시\./, '') : program.note}</span>
          {/* D-1005 실제 기간으로 센 회차면 규칙표 예시 회차의 합과 견줄 까닭이 없다 */}
          {!plan && roundsMismatch(program) && (
            <span className="t-meta break-keep text-amber-700">
              {ROUNDS_CHECK_NOTE} — 회차 합 {fMan(roundsSum(program))} · 규칙표 총액 {fMan(program.totalAmount)}
            </span>
          )}
          <span className="t-meta text-slate-500">신청: {program.applyUrl}</span>
        </Surface>
        <Disclosure title="필요 서류" hint={`업체 ${program.companyDocs.length} · 직원 ${program.employeeDocs.length}`}>
          <div className="grid gap-3 pt-1 sm:grid-cols-2">
            <div>
              <span className="t-meta font-medium text-slate-500">업체 서류</span>
              <Bullets items={program.companyDocs} tone="muted" />
            </div>
            <div>
              <span className="t-meta font-medium text-slate-500">직원 서류</span>
              <Bullets items={program.employeeDocs} tone="muted" />
            </div>
          </div>
        </Disclosure>
      </Surface>

      <div className="flex min-w-0 flex-col gap-4" aria-live="polite">
        {!form.startDate ? (
          <Surface className="flex flex-col items-center justify-center gap-2 p-8 text-center">
            <span className="t-card font-bold text-slate-700">{baseShort}을 적으면 회차별 신청 가능일과 D-day 가 나옵니다</span>
            <span className="t-sub break-keep text-slate-500">받은 회차를 표시하면 남은 금액이 바로 갱신됩니다. 표시는 이 브라우저에만 남습니다.</span>
          </Surface>
        ) : endBad ? (
          // D-982 끝날이 시작일보다 앞 — 12개월 예시로 바꿔 보이지 않는다(이미 붙인 실제 기한을 예시로 덮지 않게 · 붙이기 단추 0)
          <div data-testid="leave-endbad">
            <Surface edge="warning" showEdge className="flex flex-col gap-1 p-4 sm:p-5">
              <span className="t-meta font-medium text-slate-500">회차 일정</span>
              <p className="t-card font-bold break-keep text-slate-900">끝나는 날이 {baseShort}보다 앞이에요</p>
              <span className="t-sub break-keep text-slate-500">날짜를 고치면 회차 · 신청기한이 나옵니다.</span>
            </Surface>
          </div>
        ) : coverNoSize ? (
          // D-1005 대체인력 · 업무분담은 규모마다 단가가 달라 규모를 고를 때까지 세지 않는다 — 예시 회차를 보이지 않는다(붙이기 단추 0)
          <div data-testid="cover-nosize">
            <Surface edge="warning" showEdge className="flex flex-col gap-1 p-4 sm:p-5">
              <span className="t-meta font-medium text-slate-500">회차 일정</span>
              <p className="t-card font-bold break-keep text-slate-900">회사 규모를 고르면 회차 · 신청기한이 나와요</p>
              <span className="t-sub break-keep text-slate-500">30인 미만 · 이상에 따라 월 금액이 달라요.</span>
            </Surface>
          </div>
        ) : plan?.hold ? (
          // D-982 세지 않는 기간(2026년 전 시작 · 30일 미만) — 금액 · 회차 없이 까닭과 확인할 것만
          <div data-testid="leave-hold">
            <Surface edge="warning" showEdge className="flex flex-col gap-2 p-4 sm:p-5">
              <span className="t-meta font-medium text-slate-500">회차 일정</span>
              <p className="t-card font-bold break-keep text-slate-900">이 기간은 회차로 세지 않았어요</p>
              <Bullets items={plan.notes} tone="muted" />
            </Surface>
          </div>
        ) : (
          <>
            <Surface edge={sch.overdue > 0 ? 'danger' : sch.next7 > 0 ? 'warning' : 'neutral'} showEdge className="flex flex-col gap-2 p-4 sm:p-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="t-meta font-medium text-slate-500">회차 일정</span>
                {sch.overdue > 0 && <Badge tone="danger">신청 지연 {sch.overdue}</Badge>}
                {sch.expired > 0 && <Badge>기한 만료 {sch.expired}</Badge>}
                {sch.next7 > 0 && <Badge tone="warning">7일 내 {sch.next7}</Badge>}
                {sch.nextDday !== null && <Badge>다음 회차 D-{sch.nextDday}</Badge>}
              </div>
              <p className="t-card font-bold break-keep text-slate-900">
                총 {fMan(sch.total)} 중 <span className="text-success-700">{fMan(sch.received)}</span> 받음 · 남은 {fMan(sch.remaining)}
                {leavePlan?.capped && <span className="t-sub font-medium text-amber-700"> ({leaveCapText(leavePlan.programId)})</span>}
              </p>
              <div className="mt-1 flex flex-wrap gap-2">
                <CopyButton text={summary} />
                <ToolResultAttach
                  toolKey="employment"
                  title={`고용지원금 회차 일정 · ${program.name} · 입사 ${form.startDate}`}
                  verdict={null}
                  verdictLabel={`${program.name} · 총 ${fMan(sch.total)}`}
                  summary={summary}
                  data={{ tab: 'schedule', programId: program.id, startDate: form.startDate, ...(plan ? { endDate: plan.span.end } : {}), ...(coverPlan ? { size: form.size, monthly: coverPlan.monthly, basis: coverPlan.basis, ...(payWon ? { pay: payWon } : {}), ...(coverPlan.programId === 'replace_worker' ? { handover } : {}) } : {}), rows: sch.rows, total: sch.total, received: sch.received, remaining: sch.remaining }}
                  deadlines={[
                    ...roundDeadlines(`${program.name}(${roundName || '입사'} ${fD(form.startDate)})`, sch.rows, { mergeSameDue: !!plan }),
                    // D-1001 끝날로 센 회차면 복직(단축 끝) 날도 — 나머지 절반은 그 뒤 6개월 계속 고용해야
                    ...(leavePlan && leavePlan.rounds.length > 0 ? leaveReturnDeadline(`${program.name}(${roundName || '입사'} ${fD(form.startDate)})`, leavePlan.programId, leavePlan.span.end, today) : []),
                  ]}
                />
              </div>
              {plan && plan.notes.length > 0 && (
                // D-982 끝날로 센 회차 — 남은 날 나눈 것 · 한도 · ★ 확인할 것(특례 · 추가 지원은 넣지 않았다)
                <Disclosure title="이렇게 셌어요" hint={[spanText(plan.span.months, plan.span.restDays), plan.notes.some((n) => n.includes('★')) ? `★ ${plan.notes.filter((n) => n.includes('★')).length}` : ''].filter(Boolean).join(' · ')}>
                  <Bullets items={plan.notes} tone="muted" />
                </Disclosure>
              )}
            </Surface>
            {/* D-94: 넓은 화면에서는 오른쪽 칸(7/12)에 서므로 네 칸이면 금액이 잘린다 — 그때는 두 칸씩 */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-2 2xl:grid-cols-4">
              <MetricTile label="총 예정" value={fMan(sch.total)} />
              <MetricTile label="받음" value={fMan(sch.received)} />
              <MetricTile label="남음" value={fMan(sch.remaining)} />
              <MetricTile label="신청 지연" value={`${sch.overdue}회`} tone={sch.overdue > 0 ? 'danger' : 'neutral'} />
            </div>
            <Surface padded={false} className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left">
                <thead>
                  <tr className="border-b border-slate-200 t-meta text-slate-500">
                    <th className="px-3 py-2 font-medium">회차</th>
                    <th className="px-3 py-2 font-medium">신청 가능일 · 기한</th>
                    <th className="px-3 py-2 font-medium">D-day</th>
                    <th className="px-3 py-2 text-right font-medium">금액</th>
                    <th className="px-3 py-2 font-medium">받음</th>
                  </tr>
                </thead>
                <tbody>
                  {sch.rows.map((r) => (
                    <tr key={r.index} className="border-b border-slate-100 t-sub text-slate-700">
                      <td className="px-3 py-2 break-keep">{r.label}</td>
                      <td className="px-3 py-2">
                        <span className="t-num block">{fD(r.date)}</span>
                        {/* 신청기한은 신청 가능일 아래 한 줄로 — 휴대폰에서 표를 옆으로 밀지 않아도 보이게 */}
                        {!r.isPaid && (
                          <span className="t-meta block break-keep text-slate-500" data-testid="round-claim-by">
                            신청기한 {r.claimBy ? claimCell(r) : '★ 확인'}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <Badge tone={KIND_TONE[r.kind]}>
                          {r.isPaid ? '지급 완료' : `${r.ddayLabel} · ${r.kind}`}
                        </Badge>
                      </td>
                      <td className="px-3 py-2 text-right t-num">{fMan(r.amount)}</td>
                      <td className="px-3 py-2">
                        <label className="tap inline-flex items-center gap-1.5 t-sub text-slate-600">
                          <input type="checkbox" checked={r.isPaid} onChange={() => togglePaid(r.index)} className="size-4" aria-label={`${r.label} 받음`} />
                          받음
                        </label>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Surface>
            <p className="t-meta break-keep text-slate-400">
              {leavePlan ? leaveDateRule(leavePlan.programId) : coverPlan ? coverDateRule(coverPlan.programId) : '신청 가능일은 기준일에 회차 개월을 더한 날입니다.'} '신청 지연' 은 지금이라도 신청하면 되는 것, '기한 만료' 는 신청기한까지 지난 것입니다. 신청기한은 공식 문서로 확인한 지원금 · 회차만 적었습니다(★ 는 운영기관 확인).
              {sourceLine(program.id) ? ` 기준: ${sourceLine(program.id)}` : ''}
            </p>
          </>
        )}
      </div>
    </div>
  )
}

/* ═════════════════ ④ 4대보험 명부 진단 ═════════════════ */

interface RosterForm {
  company: string
  sido: string
  sizeType: SizeType
  prevTotal: string
  prevYouth: string
  curTotal: string
  curYouth: string
  unitYouth: string
  unitNormal: string
  unitsTouched: boolean
  /** D-302 명부 날짜로 채운 칸(직접 고치면 빠진다) — 다음 명부가 다시 채운다 */
  auto?: HeadKey[]
}

type HeadKey = 'prevTotal' | 'prevYouth' | 'curTotal' | 'curYouth'
const HEAD_KEYS: readonly HeadKey[] = ['prevTotal', 'prevYouth', 'curTotal', 'curYouth']

const EMPTY_ROSTER: RosterForm = { company: '', sido: '', sizeType: 'sme', prevTotal: '', prevYouth: '', curTotal: '', curYouth: '', unitYouth: '', unitNormal: '', unitsTouched: false }

/** 명부 날짜로 센 인원 → 네 칸 값 */
function headValues(hc: RosterHeadcount): Record<HeadKey, string> {
  return { prevTotal: headText(hc.prev.total), prevYouth: headText(hc.prev.youth), curTotal: headText(hc.cur.total), curYouth: headText(hc.cur.youth) }
}

/** 업체 주소 → 소재지 칸(서울 · 경기 · 인천 · 그 외) */
function sidoChoice(address: string): string {
  const sido = placeOf(address).sido
  if (!sido) return ''
  return ['서울', '경기', '인천'].includes(sido) ? sido : '기타'
}

const SIDO_OPTIONS: readonly Option<string>[] = [
  { value: '서울', label: '서울' },
  { value: '경기', label: '경기' },
  { value: '인천', label: '인천' },
  { value: '기타', label: '그 외(비수도권)' },
]
const SIZE_OPTIONS: readonly Option<SizeType>[] = [
  { value: 'sme', label: '중소기업' },
  { value: 'mid', label: '중견기업' },
  { value: 'other', label: '기타/확인 필요' },
]

const LEVEL_TONE: Record<LevelKey, Tone> = { likely: 'success', check: 'warning', more: 'brand', unknown: 'neutral' }

function numOrNull(v: string): number | null {
  return v.trim() === '' ? null : Number(v)
}

/**
 * D-138: 명부에서 나온 청년도약 후보 — 사람마다 참여신청 기한(입사 후 3개월)을 보이고, 고른 업체의 고용지원금 직원으로 바로 등록한다.
 * 등록은 진행 상태 '준비' · 청년도약 · 회차표 그대로. 같은 이름 + 입사일이 이미 있으면 다시 만들지 않는다.
 */
function YouthEnrollPanel({ items, onRegistered }: { items: YouthEnrollItem[]; onRegistered?: () => void }) {
  const { clientRecord, workspaceId, loadClients, missed } = useToolClient()
  const [clients, setClients] = useState<ClientOpsRecord[]>([])
  const [pick, setPick] = useState(clientRecord?.id ?? '')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ text: string; cid: string } | null>(null)
  useEffect(() => {
    if (clientRecord) return
    let alive = true
    void loadClients()
      .then((list) => {
        if (alive) setClients(list.filter((c) => !c.archivedAt))
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [clientRecord, loadClients])
  useEffect(() => {
    if (clientRecord) setPick(clientRecord.id)
  }, [clientRecord])

  const register = async () => {
    if (!pick) return
    setBusy(true)
    setMsg(null)
    try {
      const rows = await listRows(workspaceId, 'employment', 'employees')
      const existing = rows.map((r) => toOrigEmployee(r))
      const todo = notYetRegistered(items, existing, pick)
      const program = DEFAULT_PROGRAMS.youth_jump as unknown as Parameters<typeof youthEmployeeRecord>[2]
      for (const it of todo) {
        const id = `emp-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
        await saveRow(workspaceId, 'employment', 'employees', { id, clientId: pick, data: employeeRowData(youthEmployeeRecord(it, pick, program, id)) })
      }
      const skipped = items.length - todo.length
      setMsg({ text: `${todo.length}명을 청년도약 직원(준비)으로 등록했습니다${skipped > 0 ? ` · 이미 있는 ${skipped}명은 건너뜀` : ''}`, cid: pick })
      // 미청구 발굴이 방금 등록한 직원을 다시 읽게
      onRegistered?.()
    } catch (cause) {
      setMsg({ text: cause instanceof Error ? cause.message : '등록하지 못했습니다.', cid: '' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div data-testid="youth-enroll">
      <Surface edge="warning" showEdge className="flex flex-col gap-2.5 p-4 sm:p-5">
        <div className="flex flex-col gap-0.5">
          <span className="t-card font-bold break-keep text-slate-900">청년도약 참여신청 기한 {items.length}명</span>
          <span className="t-sub break-keep text-slate-600">채용 전 신청이 원칙이고, 입사 후 3개월 안까지만 예외로 받습니다. 기한이 지나면 새로 신청할 수 없습니다.</span>
        </div>
        <ul className="flex flex-col gap-1">
          {items.map((it) => (
            <li key={`${it.name}-${it.hireDate}`} className="t-sub flex flex-wrap items-baseline gap-x-2 break-keep text-slate-700">
              <b className="text-slate-900">{it.name}</b>
              <span className="tabular-nums">입사 {it.hireDate}</span>
              <Badge tone={it.daysLeft <= 14 ? 'danger' : 'warning'}>
                D-{it.daysLeft} · {it.deadline.slice(5).replace('-', '/')}까지
              </Badge>
            </li>
          ))}
        </ul>
        <p className="t-meta break-keep text-slate-500">업체 기록에 붙이면 사람마다 이 기한이 달력에 올라가고, 7일 안이면 오늘 화면 '놓치면 끝나는 기한' 에 뜹니다.</p>
        {!clientRecord && missed && clients.length === 0 && <ClientsMissed />}
        <div className="flex flex-wrap items-center gap-2">
          {!clientRecord && (
            <select aria-label="등록할 업체" value={pick} onChange={(e) => setPick(e.target.value)} className="t-sub h-11 max-w-full min-w-0 rounded-(--radius-control) border border-slate-300 bg-white px-3 text-slate-800">
              <option value="">업체 고르기</option>
              <ClientPickerOptions clients={clients} />
            </select>
          )}
          <Button variant="secondary" disabled={!pick || busy} onClick={() => void register()} data-testid="youth-enroll-register">
            {busy ? '등록 중…' : `${clientRecord ? `${clientRecord.companyName} ` : ''}직원으로 등록 (${items.length}명)`}
          </Button>
        </div>
        {msg && (
          <p className="t-sub break-keep text-slate-700" data-testid="youth-enroll-done">
            {msg.text}
            {msg.cid && (
              <>
                {' '}
                ·{' '}
                <Link className="font-medium text-brand-700 underline" to={`/tools/employment/companies?cid=${encodeURIComponent(msg.cid)}`}>
                  직원 목록 보기
                </Link>
              </>
            )}
          </p>
        )}
      </Surface>
    </div>
  )
}

/** D-302 명부 날짜로 센 인원 — 어떻게 셌는지 · 뺀 사람 · 지금 직원만 있는 명부면 주의 */
function HeadcountNote({ hc, differs, onApply }: { hc: RosterHeadcount; differs: boolean; onApply: () => void }) {
  const ex = hc.excluded
  const out = [
    ex.noEi ? `고용보험이 없는 ${ex.noEi}명(대표 · 임원으로 보임)` : '',
    ex.rel ? `대표 · 임원 표시 ${ex.rel}명` : '',
    ex.noHire ? `입사일 모름 ${ex.noHire}명` : '',
    ex.lostNoDate ? `그만둔 날을 모르는 ${ex.lostNoDate}명` : '',
  ].filter(Boolean)
  const rest = 12 - hc.cur.actualMonths
  return (
    <div className="flex flex-col gap-1.5 rounded-(--radius-control) border border-slate-200 bg-white p-3" data-testid="roster-headcount">
      {/* 어떻게 셌는지는 ? 안에 — 칸에는 숫자와 꼭 볼 주의만 */}
      <HintTip
        label="명부 날짜로 셌어요"
        tip={`입사 · 퇴사(자격 취득 · 상실) 날짜로 달마다 말일 인원을 세어 평균을 냈어요(법이 세는 방식).${rest > 0 ? ` ${hc.cur.year}년 남은 ${rest}달은 ${hc.asOf} 인원이 그대로라고 봤어요.` : ''} 청년 등 = 입사 때 만 15~34세 · 만 60세 이상(장애인 · 경력단절 여성 · 병역 · 계약직은 세무사 확인).`}
      >
        <p className="t-sub font-bold break-keep text-slate-700">명부 날짜로 셌어요</p>
      </HintTip>
      <p className="t-body font-bold break-keep text-slate-900 tabular-nums">
        {hc.prev.year}년 매월 말 평균 {headText(hc.prev.total)}명 → {hc.cur.year}년 {headText(hc.cur.total)}명{rest > 0 && <span className="t-sub font-semibold text-slate-500">(예상)</span>}
      </p>
      {out.length > 0 && <p className="t-meta break-keep text-slate-600">뺀 사람: {out.join(' · ')}</p>}
      {hc.basis === 'current' && (
        <p className="t-meta font-semibold break-keep text-amber-700" data-testid="roster-headcount-current">
          ★ 지금 직원만 있는 명부 — 작년에 그만둔 사람이 있으면 공제가 줄어요
        </p>
      )}
      {differs && (
        <Button variant="secondary" size="sm" className="self-start" onClick={onApply} data-testid="roster-headcount-apply">
          명부 값으로 네 칸 채우기
        </Button>
      )}
    </div>
  )
}

function RosterTab() {
  const [form, setForm] = useStored<RosterForm>('roster', EMPTY_ROSTER)
  const set = <K extends keyof RosterForm>(k: K, v: RosterForm[K]) => setForm((f) => ({ ...f, [k]: v }))
  const { clientRecord, clientName, workspaceId: rosterWorkspaceId } = useToolClient()
  const rosterClientId = clientRecord?.id ?? ''
  // 업체에서 열었으면 업체명은 이미 안다 (D-90)
  const { note: prefillNote } = usePrefillFromClient((facts) => {
    const filled: string[] = []
    const sido = form.sido ? '' : sidoChoice(facts.address)
    const company = form.company || !facts.companyName ? '' : facts.companyName
    if (company) filled.push('업체명')
    // D-302 세액공제 단가(수도권 · 지방)가 업체 주소로 정해지게
    if (sido) filled.push('사업장 소재지')
    if (filled.length) setForm((f) => ({ ...f, ...(company ? { company } : {}), ...(sido ? { sido } : {}) }))
    return filled
  })
  // 붙여 넣은 명부 글자와 직원 목록은 저장하지 않는다 — 주민등록번호가 섞여 있을 수 있다
  const [text, setText] = useState('')
  const [employees, setEmployees] = useState<RosterEmployee[] | null>(null)
  const [meta, setMeta] = useState<RosterMeta | null>(null)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const [baseDate] = useState(() => new Date())

  const region: RegionType | null = form.sido ? (['서울', '경기', '인천'].indexOf(form.sido) >= 0 ? 'metro' : 'local') : null
  // D-334 지원금도 지역 금액으로(고령자 계속고용 — 비수도권 월 40만) · 소재지를 모르면 수도권 금액
  const subsidyRegion = region === 'local' ? '비수도권' : region === 'metro' ? '수도권' : null
  // D-319 '올해' 늘어난 인원 — 2026년부터는 개편표(1 · 2 · 3년 차)
  const units = defaultTaxUnits(region, form.sizeType, baseDate.getFullYear())
  const unitYouth = form.unitsTouched && form.unitYouth !== '' ? form.unitYouth : String(units.youth)
  const unitNormal = form.unitsTouched && form.unitNormal !== '' ? form.unitNormal : String(units.normal)

  const analysis: RosterAnalysis | null = useMemo(() => (employees && employees.length > 0 ? analyzeRoster(employees, { baseDate }) : null), [employees, baseDate])
  // D-211: '올해 상시근로자' 는 재직 중인 사람만(상실한 사람 빼고) — 예전에는 명부 줄 수 전부라 늘어난 인원 · 공제가 부풀었다.
  // D-302: 네 칸(작년 · 올해 × 전체 · 청년 등)을 명부 날짜로 센 매월 말 평균으로 채운다 — 법이 세는 방식 · 전년 인원을 몰라도 계산된다.
  // 명부가 채운 칸이면 다음 명부가 다시 채운다(직접 적은 칸은 그대로 — 대신 [명부 값으로] 단추)
  const headcount = useMemo(() => (employees && employees.length ? rosterHeadcount(employees, { baseDate, issueDate: meta?.issueDate ?? null }) : null), [employees, meta, baseDate])
  const fillFromRoster = (list: RosterEmployee[], m: RosterMeta | null, force = false) => {
    const hc = rosterHeadcount(list, { baseDate, issueDate: m?.issueDate ?? null })
    if (!hc) return
    const v = headValues(hc)
    setForm((f) => {
      const auto = new Set(f.auto ?? [])
      const next: RosterForm = { ...f }
      for (const k of HEAD_KEYS) {
        if (!force && f[k] !== '' && !auto.has(k)) continue
        next[k] = v[k]
        auto.add(k)
      }
      return { ...next, auto: [...auto] }
    })
  }
  const setHead = (k: HeadKey, v: string) => setForm((f) => ({ ...f, [k]: v, auto: (f.auto ?? []).filter((x) => x !== k) }))
  const headDiffers = !!headcount && HEAD_KEYS.some((k) => form[k] !== headValues(headcount)[k])
  // D-138: 지금 참여신청할 수 있는 청년도약 후보 — 기한이 달력 · 오늘에 붙고, 직원으로 바로 등록할 수 있다
  const youthItems = useMemo(() => (analysis ? youthEnrollItems(analysis.rows, baseDate) : []), [analysis, baseDate])
  // 미청구 지원금 발굴 — 이 업체로 이미 등록한 직원(신청 · 진행 중)은 '이미 신청' 으로 뺀다. 업체를 안 골랐으면 명부만으로 본다
  //  - none    : 업체를 고르지 않음(명부만으로 본다 — 업체 기록에는 싣지 않는다)
  //  - loading : 읽는 중 · failed : 못 읽음 → '등록 직원 없음' 으로 보지 않는다(견주지 못했다고 알리고 업체 기록에도 싣지 않는다)
  const [reg, setReg] = useState<{ state: UnclaimedRegState; list: RegisteredEmp[] }>({ state: 'none', list: [] })
  const [regTick, setRegTick] = useState(0)
  useEffect(() => {
    if (!rosterClientId) {
      setReg({ state: 'none', list: [] })
      return
    }
    let alive = true
    // 업체가 바뀌면 앞 업체의 직원 목록을 비우고 다시 읽는다
    setReg({ state: 'loading', list: [] })
    void listRows(rosterWorkspaceId, 'employment', 'employees')
      .then((rows) => {
        if (alive) setReg({ state: 'ready', list: rows.map((r) => toOrigEmployee(r) as RegisteredEmp & { companyId?: unknown }).filter((e) => String((e as { companyId?: unknown }).companyId ?? '') === rosterClientId) })
      })
      .catch(() => {
        if (alive) setReg({ state: 'failed', list: [] })
      })
    return () => {
      alive = false
    }
  }, [rosterClientId, rosterWorkspaceId, regTick])
  // 정년 도래 예측 — 회사 정년은 그 업체 기록의 '정년 · 계속고용' 칸(취업규칙에서 읽은 값). 업체를 안 골랐으면 법정 하한으로 본 참고
  const retireLine = clientRecord ? customFactValue(clientRecord, '정년 · 계속고용') : ''
  // 회사 정년을 알면(늘리거나 없앤 회사 빼고) 그 나이 전의 60대는 미청구 발굴의 계속고용 줄에서 뺀다 — 정년 도래 판이 본다(두 판이 다르게 말하지 않게)
  const retireAgeForUnclaimed = unclaimedRetireAge(companyRetireOf(retireLine))
  // D-1091 강화 · 옹진 · 가평 · 연천은 청년도약에서 비수도권 — 연 업체의 주소가 고른 소재지와 맞을 때만
  const clientYouth = youthRegionOf(clientRecord?.businessAddress)
  const youthAt = subsidyRegion === '수도권' && clientYouth === '비수도권' && /^(서울|경기|인천)/.test((clientRecord?.businessAddress ?? '').trim()) ? '비수도권' : subsidyRegion
  const unclaimed = useMemo(
    () => (analysis ? findUnclaimed({ rows: analysis.rows, registered: reg.list, today: baseDate, region: subsidyRegion, youthRegion: subsidyRegion ? youthAt : null, retireAge: retireAgeForUnclaimed }) : []),
    [analysis, reg.list, baseDate, subsidyRegion, youthAt, retireAgeForUnclaimed],
  )
  const retirePlan = useMemo(() => (analysis ? buildRetirePlan({ rows: analysis.rows, today: baseDate, ruleLine: retireLine }) : null), [analysis, baseDate, retireLine])
  // 등록 직원과 견준 결과만 업체 기록에 싣는다 — 견주지 못한 채(업체 없음 · 읽는 중 · 못 읽음) 저장하면 이미 신청한 직원이 '확인할 것' 으로 남는다
  const unclaimedReady = reg.state === 'ready'
  const estimate = useMemo(
    () => estimateTaxCredit({ region, sizeType: form.sizeType, prevTotal: numOrNull(form.prevTotal), prevYouth: numOrNull(form.prevYouth), curTotal: numOrNull(form.curTotal), curYouth: numOrNull(form.curYouth), unitYouth, unitNormal }),
    [region, form.sizeType, form.prevTotal, form.prevYouth, form.curTotal, form.curYouth, unitYouth, unitNormal],
  )
  /** 업체 기록에 붙일 것 — 그 업체(연 업체)에 붙일 때만 등록 직원과 견준 미청구 요약 · 그 업체 정년으로 센 정년 도래 요약 · 그 기한을 싣는다 */
  const rosterPayload = (targetId: string): { data: unknown; deadlines: ToolDeadline[] } => {
    if (!analysis) return { data: null, deadlines: [] }
    const own = !!rosterClientId && targetId === rosterClientId
    const retireOn = own && !!retirePlan && retirePlan.soon + retirePlan.later > 0
    return {
      data: {
        tab: 'roster',
        company: form.company,
        counts: analysis.counts,
        subsidySummary: analysis.subsidySummary.map((s) => ({ key: s.key, name: s.name, candidateCount: s.candidateCount, level: s.level })),
        // D-191: 최대 예상 지원금(원) — 업체 상세 '먼저 제안할 것' 에 금액으로
        subsidyTotal: estimateSubsidyTotal(analysis.subsidySummary, subsidyRegion),
        estimate,
        // D-302 명부 날짜로 센 인원 — 맞춤 추천이 칸을 비워 둔 때에도 세액공제를 다시 계산한다
        ...(headcount ? { headcount } : {}),
        issueDate: meta?.issueDate ?? null,
        employees: analysis.rows.map((r) => ({ name: r.emp.name, age: r.diag.age, candidates: r.diag.candidates.map((c) => `${c.key}:${c.level}`) })),
        // 미청구 지원금 발굴 요약 — 맞춤 추천 카드가 같은 값을 읽는다(생년월일 · 입사일은 싣지 않는다)
        ...(own && unclaimedReady ? { unclaimed: unclaimedForRecord(unclaimed) } : {}),
        // 정년 도래 예측 요약 — 수 · 분기 · 상담 권장일만(이름 · 생년월일 · 생일을 되짚는 날짜 0)
        ...(retireOn && retirePlan ? { retire: retireForRecord(retirePlan, baseDate) } : {}),
      },
      deadlines: [...youthEnrollDeadlines(youthItems), ...(own && unclaimedReady ? unclaimedDeadlines(unclaimed) : []), ...(retireOn && retirePlan ? retireConsultDeadline(retirePlan) : [])],
    }
  }
  const stale = meta?.issueDate ? rosterStaleness(meta.issueDate, baseDate) : null
  const staleText = stale ? (stale.level === 'high' ? `${stale.days}일 경과 · 최신 명부 확인 필요` : stale.level === 'warn' ? `${stale.days}일 경과` : null) : null

  const runText = () => {
    setNotice('')
    const r = parseRosterText(text)
    if (!r.employees.length) {
      setEmployees(null)
      setMeta(null)
      setNotice('직원 후보를 찾지 못했습니다. 주민등록번호(앞 6자리-뒷자리) 또는 생년월일이 있는 명부 글자인지 확인해 주세요.')
      return
    }
    setEmployees(r.employees)
    setMeta(r.meta)
    fillFromRoster(r.employees, r.meta)
    setNotice(r.missingCount > 0 ? `${r.employees.length}명 후보 · 이름·생년월일·입사일이 빈 ${r.missingCount}명은 확인이 필요합니다.` : `${r.employees.length}명 후보를 찾았습니다.`)
  }

  /** 업체 서류함에 올려 둔 명부로 바로 진단 (D-90) */
  const runFromDocbox = async () => {
    setNotice('')
    try {
      const got = await fetchClientDocFile(clientRecord, 'payrollRoster')
      if (!got) {
        setNotice('서류함에 올려 둔 명부 파일이 없습니다. 파일을 먼저 올려 주세요.')
        return
      }
      await runFile(got.file)
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : '서류함 파일을 읽지 못했습니다.')
    }
  }

  const runFile = async (file: File) => {
    setBusy(true)
    setNotice('')
    try {
      const r = await parseRosterFile(file)
      if (!r.ok || !r.employees) {
        setEmployees(null)
        setMeta(null)
        setNotice(
          r.error === 'unsupported'
            ? '엑셀(.xlsx · .xls) · PDF · CSV/TSV 글자 파일을 읽습니다.'
            : r.error === 'no_text'
              ? 'PDF 에서 글자를 찾지 못했습니다. 스캔본이면 글자를 복사해 아래 칸에 붙여 넣어 주세요.'
              : r.error === 'no_rows' || r.error === 'empty'
                ? '직원 행을 찾지 못했습니다. 헤더(성명·주민등록번호·취득일)가 있는 명부인지 확인해 주세요.'
                : `읽지 못했습니다${r.message ? ` (${r.message})` : ''}.`,
        )
        return
      }
      setEmployees(r.employees)
      setMeta(r.meta ?? null)
      fillFromRoster(r.employees, r.meta ?? null)
      setNotice(`${file.name} 에서 ${r.employees.length}명 후보를 찾았습니다.`)
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const clearAll = () => {
    setText('')
    setEmployees(null)
    setMeta(null)
    setNotice('')
  }

  const copyText = analysis
    ? buildCopyText({
        company: form.company,
        totalEmp: analysis.counts.totalEmp,
        youthCount: analysis.counts.youthCount,
        seniorCount: analysis.counts.seniorCount,
        eiCheckCount: analysis.eiCheckCount,
        wcCheckCount: analysis.wcCheckCount,
        partialInsCount: analysis.partialInsCount,
        relCheckCount: analysis.relCheckCount,
        candidateSubsidyCount: analysis.candidateSubsidyCount,
        estimate,
        issueDate: meta?.issueDate ?? null,
        staleText,
      })
    : ''

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <Surface className="flex flex-col gap-5 p-4 sm:p-5">
        <Surface edge="brand" showEdge className="p-3">
          <p className="t-sub break-keep text-slate-600">
            명부는 이 브라우저 안에서만 읽습니다. 주민등록번호는 생년월일·성별만 뽑고 원본은 어디에도 저장하지 않으며, 화면에는 마스킹값(900101-1******)만 보입니다. 붙여 넣은 글자도 화면을 떠나면 남지 않습니다.
          </p>
        </Surface>
        <PrefillNote note={prefillNote} />
        <Field label="① 업체명 (요약 문구용 · 선택)">
          <input type="text" aria-label="업체명" value={form.company} onChange={(e) => set('company', e.target.value)} className={inputCls} placeholder="예: 미래상사" />
        </Field>
        <Field label="② 4대보험 가입자 명부 파일 (엑셀 · PDF · CSV/TSV)" hint="엑셀(.xlsx · 옛 .xls · EDI 에서 받은 엑셀)은 그대로 올리면 됩니다. 스캔 PDF 는 글자 인식으로 넘어가며 처음 한 번은 다소 걸립니다.">
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls,.pdf,.csv,.tsv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,application/pdf,text/csv,text/plain"
            aria-label="명부 파일"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void runFile(f)
            }}
            className="t-sub block w-full text-slate-600 file:mr-3 file:rounded-(--radius-control) file:border file:border-slate-300 file:bg-white file:px-3 file:py-2 file:t-sub file:font-medium file:text-slate-700"
          />
        </Field>
        {/* 업체 서류함에 올려 둔 명부로 바로 (D-90) */}
        {clientRecord && (
          hasDocFile(clientRecord, 'payrollRoster') ? (
            <Button variant="secondary" disabled={busy} onClick={() => void runFromDocbox()} data-testid="employment-from-docbox">
              <FolderOpen aria-hidden="true" className="size-4" />
              {busy ? '서류함에서 읽는 중…' : `${clientName} 서류함의 4대보험 명부로 진단`}
            </Button>
          ) : (
            <p className="t-sub flex items-start gap-1.5 break-keep text-danger-700" data-testid="employment-docbox-missing">
              <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              서류함에 4대보험 가입자 명부가 없습니다 — 올려 두면 여기서 바로 진단합니다.
            </p>
          )
        )}
        <Field label="③ 또는 명부 글자 붙여넣기" hint="PDF 에서 복사한 글자, 홈택스·고용24 화면 복사본 모두 됩니다">
          <textarea aria-label="명부 글자" value={text} onChange={(e) => setText(e.target.value)} rows={7} className={`${inputCls} font-mono text-[0.875rem]`} placeholder={'성명 주민등록번호 국민연금 건강보험 산재보험 고용보험\n홍길동 980310-1****** 2026-01-05 2026-01-05 2026-01-05 2026-01-05'} />
        </Field>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Button variant="primary" disabled={busy || !text.trim()} onClick={runText} className="w-full sm:w-auto">
            <Upload aria-hidden="true" className="size-4" /> {busy ? '읽는 중…' : '붙여 넣은 글자로 진단'}
          </Button>
          <Button variant="ghost" size="sm" onClick={clearAll}>
            <RotateCcw aria-hidden="true" className="size-4" /> 처음부터
          </Button>
        </div>
        {notice && <p className="t-sub break-keep text-slate-600">{notice}</p>}

        <Disclosure title="통합고용세액공제 예상 입력" hint="전년도·올해 상시근로자 수와 소재지" defaultOpen>
          <div className="flex flex-col gap-4 pt-2">
            <ChoiceGroup label="사업장 소재지" value={form.sido} options={SIDO_OPTIONS} onChange={(v) => set('sido', v)} />
            <ChoiceGroup label="기업 규모" value={form.sizeType} options={SIZE_OPTIONS} onChange={(v) => set('sizeType', v)} />
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="전년도 상시근로자" value={form.prevTotal} onChange={(v) => setHead('prevTotal', v)} unit="명" decimal />
              <NumberField label="전년도 청년 등" value={form.prevYouth} onChange={(v) => setHead('prevYouth', v)} unit="명" decimal />
              <NumberField label="올해 상시근로자" value={form.curTotal} onChange={(v) => setHead('curTotal', v)} unit="명" decimal />
              <NumberField label="올해 청년 등" value={form.curYouth} onChange={(v) => setHead('curYouth', v)} unit="명" decimal />
              <NumberField label="청년 등 단가" value={unitYouth} onChange={(v) => setForm((f) => ({ ...f, unitYouth: v, unitsTouched: true }))} unit="만원" hint={units.table === 2026 ? `2026년 개편 1년 차 — 유지하면 ${units.schedule.youth[1].toLocaleString()} · ${units.schedule.youth[2].toLocaleString()}만원` : '귀속연도 법령표 확인 필요'} />
              <NumberField label="일반 단가" value={unitNormal} onChange={(v) => setForm((f) => ({ ...f, unitNormal: v, unitsTouched: true }))} unit="만원" />
            </div>
            {headcount && <HeadcountNote hc={headcount} differs={headDiffers} onApply={() => employees && fillFromRoster(employees, meta, true)} />}
            {form.unitsTouched && (
              <Button variant="ghost" size="sm" onClick={() => setForm((f) => ({ ...f, unitYouth: '', unitNormal: '', unitsTouched: false }))}>
                기본 단가로 되돌리기
              </Button>
            )}
          </div>
        </Disclosure>
      </Surface>

      <div className="flex min-w-0 flex-col gap-4" aria-live="polite">
        {!analysis ? (
          <Surface className="flex flex-col items-center justify-center gap-2 p-8 text-center">
            <span className="t-card font-bold text-slate-700">명부를 올리거나 붙여 넣으면 직원별 후보가 나옵니다</span>
            <span className="t-sub break-keep text-slate-500">청년·고령·여성·신규 입사 추정을 나누고, 고용보험·산재보험 확인이 필요한 사람과 지원금별 후보 인원을 셉니다.</span>
          </Surface>
        ) : (
          <>
            <Surface edge={analysis.candidateSubsidyCount > 0 ? 'success' : 'neutral'} showEdge className="flex flex-col gap-2 p-4 sm:p-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="t-meta font-medium text-slate-500">명부 1차 검토</span>
                <Badge tone={analysis.candidateSubsidyCount > 0 ? 'success' : 'neutral'}>후보 지원금 {analysis.candidateSubsidyCount}건</Badge>
                <Badge tone="warning">확인 항목 {analysis.checkItemCount}</Badge>
                {meta?.workplace && <Badge>{meta.workplace}</Badge>}
                {staleText && <Badge tone={stale?.level === 'high' ? 'danger' : 'warning'}>발급 {staleText}</Badge>}
              </div>
              <p className="t-card font-bold break-keep text-slate-900" data-testid="roster-subsidy-line">
                {analysis.counts.totalEmp}명 중 청년 추정 {analysis.counts.youthCount}명 · 고령 {analysis.counts.seniorCount}명 · 조건 충족 시 최대 {formatWon(estimateSubsidyTotal(analysis.subsidySummary, subsidyRegion))} 검토 가능성
              </p>
              <p className="t-meta break-keep text-amber-700">
                {SUBSIDY_ESTIMATE_NOTE} · 청년은 입사일 기준 나이{subsidyRegion ? ` · ${subsidyRegion} 금액` : ' · 소재지를 고르면 지역 금액'}{' '}
                {/* D-334 지원금 금액이 어디서 왔는지 — 계산 기준표 고용지원금 칸 */}
                <Link to="/tools/tax?m=basis&s=subsidy" className="font-semibold text-brand-800 underline underline-offset-2" data-testid="subsidy-basis">
                  지원금 기준표
                </Link>
              </p>
              {estimate.computable && estimate.creditTotal != null && (
                <p className="t-sub text-slate-600">
                  통합고용세액공제 예상 <b className="text-slate-900">약 {formatWon(estimate.creditTotal)}</b> (증가 {estimate.incTotal}명 · 1차 추정 · 확정 아님)
                  {/* D-324 명부로 센 인원에서는 흔한 일(나이 든 직원이 나가고 청년이 들어옴) — 잘못이 아니라 전체 증가만큼만 청년 등으로 센다 */}
                  {estimate.needsRecheck && <span className="text-amber-700" data-testid="credit-youth-capped"> · 청년 등 증가가 전체 증가보다 커서 전체 증가({estimate.incTotal}명)만큼만 청년 등 단가로 셌어요 — 직접 적은 값이면 확인</span>}
                  {/* D-319 2026년 개편 — 인원을 유지하면 2 · 3년 차가 커진다(직접 고친 단가에는 쓰지 않음) */}
                  {units.table === 2026 && !form.unitsTouched && estimate.creditTotal > 0 && (
                    <span className="block" data-testid="credit-years">
                      {(() => {
                        const [y1, y2, y3] = creditYears(units, estimate.incYouth ?? 0, estimate.incNormal ?? 0)
                        return `2026년 개편 — 1년 차 ${formatWon(y1)} · 인원을 유지하면 2년 차 ${formatWon(y2)} · 3년 차 ${formatWon(y3)}(3년 합계 ${formatWon(y1 + y2 + y3)}) `
                      })()}
                      {/* D-326 단가 표가 어디서 왔는지 — 계산 기준표 통합고용세액공제 칸 */}
                      <Link to="/tools/tax?m=basis&s=employ" className="font-semibold text-brand-800 underline underline-offset-2" data-testid="credit-basis">
                        단가 기준표
                      </Link>
                    </span>
                  )}
                </p>
              )}
              <div className="mt-1 flex flex-wrap gap-2">
                <CopyButton text={copyText} />
                <ToolResultAttach
                  toolKey="employment"
                  title="4대보험 명부 진단"
                  verdict={analysis.candidateSubsidyCount > 0 ? 'candidates' : 'none'}
                  verdictLabel={`후보 지원금 ${analysis.candidateSubsidyCount}건 · 확인 항목 ${analysis.checkItemCount}`}
                  summary={copyText}
                  data={rosterPayload(rosterClientId).data}
                  deadlines={rosterPayload(rosterClientId).deadlines}
                  // 연 업체의 기록(등록 직원 · 정년 규정)으로 센 요약 · 기한은 그 업체에 붙일 때만 — [다른 업체에 붙이기] 로 고른 업체에는 싣지 않는다
                  payloadFor={rosterPayload}
                />
                {/* D-128: 명부에서 센 재직 인원을 업체 정보로 — 정책자금 · 연구소 등이 다시 묻지 않게 */}
                <FactSendButton factKey="employeeCount" value={String(analysis.counts.activeCount)} display={`${analysis.counts.activeCount}명`} source="payrollRoster" asOf={meta?.issueDate ?? ''} />
              </div>
            </Surface>

            {youthItems.length > 0 && <YouthEnrollPanel items={youthItems} onRegistered={() => setRegTick((t) => t + 1)} />}
            <UnclaimedPanel items={unclaimed} company={form.company} regState={reg.state} registeredCount={reg.list.length} />
            {retirePlan && <RetirePlanPanel plan={retirePlan} company={form.company} hasClient={!!rosterClientId} />}

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <MetricTile label="총 인원" value={`${analysis.counts.totalEmp}명`} hint={`재직 추정 ${analysis.counts.activeCount}`} />
              <MetricTile label="청년 추정" value={`${analysis.counts.youthCount}명`} hint="입사일 기준 나이" />
              <MetricTile label="신규 입사 추정" value={`${analysis.counts.newHireCount}명`} hint="약 13개월 이내" />
              <MetricTile label="고용보험 확인" value={`${analysis.eiCheckCount}명`} tone={analysis.eiCheckCount > 0 ? 'warning' : 'neutral'} hint={`특수관계 확인 ${analysis.relCheckCount}`} />
            </div>

            <Section title="지원금별 후보">
              <div className="grid gap-2.5 sm:grid-cols-2">
                {analysis.subsidySummary.map((s) => (
                  <Surface key={s.key} edge={LEVEL_TONE[s.level]} showEdge className="flex flex-col gap-1.5 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="t-body font-bold break-keep text-slate-900">{s.name}</span>
                      <Badge tone={LEVEL_TONE[s.level]}>{LEVELS[s.level].label}</Badge>
                    </div>
                    <span className="t-sub text-slate-700">
                      후보 <b className="text-slate-900">{s.candidateCount}명</b> · 확인 {s.check} · 추가자료 {s.more}
                      {s.expired > 0 && (
                        <span data-testid="roster-expired" className="text-slate-500">
                          {' '}
                          · 입사일로 신청 기한 지나 뺀 {s.expired}명
                        </span>
                      )}
                    </span>
                    <span className="t-meta break-keep text-slate-500">{s.note}</span>
                    {s.key === 'senior_continue' && clientRecord && <SeniorRuleNote record={clientRecord} />}
                    <span className="t-meta text-slate-400">
                      {CONFIDENCE_META[s.confidence].label} · {s.confReason}
                    </span>
                  </Surface>
                ))}
              </div>
            </Section>

            <Section title="직원별 1차 검토" count={analysis.rows.length}>
              <Surface padded={false} className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left">
                  <thead>
                    <tr className="border-b border-slate-200 t-meta text-slate-500">
                      <th className="px-3 py-2 font-medium">이름</th>
                      <th className="px-3 py-2 font-medium">생년(마스킹)</th>
                      <th className="px-3 py-2 font-medium">나이</th>
                      <th className="px-3 py-2 font-medium">입사(취득)일</th>
                      <th className="px-3 py-2 font-medium">보험</th>
                      <th className="px-3 py-2 font-medium">후보</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analysis.rows.map((r, i) => (
                      <tr key={`${r.emp.name}-${i}`} className={`border-b border-slate-100 t-sub ${r.diag.active ? 'text-slate-700' : 'text-slate-400'}`}>
                        <td className="px-3 py-2 break-keep">
                          {r.emp.name}
                          {!r.diag.active && <span className="t-meta ml-1 text-slate-400">상실</span>}
                        </td>
                        <td className="px-3 py-2 t-num">{r.emp.rrnMasked ?? r.emp.birthDate ?? '-'}</td>
                        <td className="px-3 py-2 t-num">
                          {r.diag.age ?? '-'}
                          {r.diag.isYouth && <span className="t-meta ml-1 text-brand-700">청년</span>}
                          {r.diag.isSenior && <span className="t-meta ml-1 text-slate-500">고령</span>}
                          {r.diag.isFemale && <span className="t-meta ml-1 text-slate-500">여</span>}
                        </td>
                        <td className="px-3 py-2 t-num">
                          {r.emp.hireDate ?? '-'}
                          {r.emp.multiDates && <span className="t-meta ml-1 text-warning-700">날짜 여러 개</span>}
                        </td>
                        <td className="px-3 py-2 break-keep">
                          {r.emp.insuranceRaw || '-'}
                          {r.diag.eiNeedsCheck && <span className="t-meta ml-1 text-warning-700">고용 확인</span>}
                          {r.diag.relCheck && <span className="t-meta ml-1 text-danger-700">특수관계 확인</span>}
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex flex-wrap gap-1">
                            {r.diag.candidates.length === 0 && r.diag.expired.length === 0 ? (
                              <span className="t-meta text-slate-400">-</span>
                            ) : (
                              r.diag.candidates.map((c) => (
                                <Badge key={c.key} tone={LEVEL_TONE[c.level]}>
                                  {SUBSIDY_SHORT[c.key] ?? c.key} · {LEVELS[c.level].label}
                                </Badge>
                              ))
                            )}
                            {r.diag.expired.length > 0 && (
                              <span className="t-meta break-keep text-slate-400" title={r.diag.expired.map((c) => c.note).join('\n')}>
                                기한 지나 뺌: {r.diag.expired.map((c) => SUBSIDY_SHORT[c.key] ?? c.key).join(' · ')}
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Surface>
            </Section>

            <Disclosure title="직원별 확인 문구" hint="후보마다 왜 확인이 필요한지 · 왜 뺐는지">
              <ul className="flex flex-col gap-2">
                {analysis.rows
                  .filter((r) => r.diag.candidates.length > 0 || r.diag.expired.length > 0)
                  .map((r, i) => (
                    <li key={`${r.emp.name}-${i}`} className="flex flex-col gap-0.5">
                      <span className="t-body font-medium text-slate-800">{r.emp.name}</span>
                      {r.diag.candidates.map((c) => (
                        <span key={c.key} className="t-sub break-keep text-slate-600">
                          · {SUBSIDY_SHORT[c.key] ?? c.key}: {c.note}
                        </span>
                      ))}
                      {r.diag.expired.map((c) => (
                        <span key={`x-${c.key}`} className="t-sub break-keep text-slate-500">
                          · {SUBSIDY_SHORT[c.key] ?? c.key} 뺌: {c.note}
                        </span>
                      ))}
                    </li>
                  ))}
              </ul>
            </Disclosure>
            <Disclosure title="추가 확인자료" hint={`${EMP_DOC_CHECKLIST.length}개`}>
              <Bullets items={EMP_DOC_CHECKLIST} tone="muted" />
            </Disclosure>
            <Disclosure title="세액공제 확인 목록" hint={`${TAX_CHECKLIST.length}개`}>
              <Bullets items={TAX_CHECKLIST} tone="muted" />
            </Disclosure>
            <Disclosure title="요약 미리보기 (직원 정보 없음)">
              <pre className="t-sub whitespace-pre-wrap break-keep text-slate-600">{copyText}</pre>
            </Disclosure>
          </>
        )}
      </div>
    </div>
  )
}

const SUBSIDY_SHORT: Record<string, string> = {
  youth_jump: '청년도약',
  emp_promo: '고용촉진',
  senior_continue: '계속고용',
  senior_intern: '시니어',
  saeil_women: '새일여성',
  parental: '육아',
}

/** D-343 고령자 계속고용 카드 — 업체 취업규칙에서 읽은 정년 · 재고용 조항(D-339). 없으면 올리라고 */
function SeniorRuleNote({ record }: { record: ClientOpsRecord }) {
  const line = customFactValue(record, '정년 · 계속고용')
  const has = continuingOf(line)
  if (!line)
    return (
      <span className="t-meta break-keep text-slate-600" data-testid="senior-rule" data-state="none">
        취업규칙(정년 · 재고용 조항)을 업체 서류함에 올리면 이 지원금 요건을 바로 봐요.
      </span>
    )
  return (
    <span className={`t-meta break-keep font-semibold ${has === 'no' ? 'text-amber-700' : has === 'yes' ? 'text-success-700' : 'text-slate-700'}`} data-testid="senior-rule" data-state={has ?? 'unknown'}>
      취업규칙: {line.replace(/\s*\(취업규칙\)$/, '')}
      {has === 'no' ? ' — 정년을 1년 넘게 운영한 회사가 재고용 · 정년 연장 제도를 넣어 시행하면 대상이 될 수 있어요' : has === 'yes' ? ' — 제도를 넣기 전에 정년을 1년 넘게 운영했는지 · 시행한 날 확인' : ''}
    </span>
  )
}
