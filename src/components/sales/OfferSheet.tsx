/**
 * D-1012 제안서 한 장 만들기 — ① 말씀하신 것 → ② 해 드릴 일 → ③ 비용 → ④ 종이. 한 화면에 한 가지만 묻는다.
 *
 *  - 항목 · 하는 일 · 금액은 컨설턴트가 적는다(앞서 내가 쓴 같은 이름이면 그때 적은 것을 이어 채운다). 상품표 · 판정 · 예상 금액은 쓰지 않는다.
 *  - ③ 에서 [저장하고 보기] 를 누르면 업체 기록의 제안 칸에 남는다 — 계약 완료 창이 이 항목 · 금액으로 열린다.
 *  - 인쇄 · 복사하면 3일 뒤 '영업 제안 반응 확인' 할 일 한 줄. 고객이 받았다고 적지는 않는다(전달 · 반응은 그 할 일에서 사람이).
 *  - 적던 것은 닫아도 이 탭에 남는다. 화면은 창(Modal), 종이는 body 바로 아래 .print-document.print-solo(진단서와 같은 틀).
 */
import { SmsButton } from '../ops/SmsButton'
import { Suspense, lazy, useEffect, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { Copy, Plus, Printer, X } from 'lucide-react'
import { isCustomServiceKey, type ClientOpsRecord, type OfferYearRow } from '../../types/clientOps'
import { SERVICES } from '../../content/clientOpsCatalog'
import {
  OFFER_HEARD_MAX,
  OFFER_LINES_MAX,
  OFFER_NAME_MAX,
  OFFER_SCOPE_MAX,
  OFFER_TERMS,
  OFFER_TERMS_MAX,
  buildOfferDoc,
  cleanOffer,
  mainLines,
  offerChips,
  offerFeeOf,
  offerFeeText,
  offerHeard,
  offerKakao,
  offerTotalText,
  savedOffer,
  sumText,
  toggleTerm,
  type OfferDoc,
  type OfferInput,
} from '../../services/offerSheet'
import { pastDays, pastDaysText, pastFees, pastFeesText, type Past } from '../../services/workPast'
import { SPAN_MAX, spanOf, spanSay, spanWord } from '../../services/workSpan'
import { everyMark, everyOfLine } from '../../services/feeEvery'
import { EverySelect } from '../ops/MonthlyFees'
import { pickVoices } from '../../services/clientReviews'
import { VoicePicker } from './VoicePicker'
import { TrackPicker } from './TrackPicker'
import { pickTrack, trackItems } from '../../services/trackRecord'
import { useBrandProfile } from '../../services/brandProfile'
import { useSenderLine } from '../layout/useCurrentUser'
import { Modal } from '../ui/Modal'
import { ShowPaperButton } from '../ui/ShowPaperButton'
import { Button } from '../ui/Button'
import { copyText } from '../../lib/copyText'

const OfferYearPicker = lazy(() => import('./OfferYearPicker'))

interface DraftLine {
  name: string
  scope: string
  fee: string
  /** D-1019 매달 받는 비용 */
  monthly?: true
  every?: 3 | 6 | 12
  /** D-1126 걸리는 기간(적은 그대로) */
  span?: string
  /** D-1119 원하시면 더 해 드릴 일 — 합계에 넣지 않는다 */
  opt?: true
  /** 앞서 내가 쓴 글 · 금액을 이어 채운 줄 — 맞는지 보라고 알린다 */
  past?: boolean
}
interface Draft {
  heard: string[]
  lines: DraftLine[]
  terms: string
  /** D-1058 넣을 후기 — '업체 id/후기 id' */
  voices?: string[]
  /** D-1099 넣을 '함께한 결과' — 열쇠 */
  results?: string[]
  /** D-1113 넣을 '앞으로 1년' */
  year?: OfferYearRow[]
  /** 직접 적기 칸에 적고 아직 [넣기] 를 안 누른 글 — 창을 닫아도 남고 [다음] 이면 들어간다 */
  typedHeard?: string
  typedLine?: string
  /** 이 글을 쓰기 시작할 때 저장돼 있던 제안 — 그 사이 다른 기기에서 저장했으면 저장된 것부터 보인다 */
  base?: string
  /** 저장된 것을 먼저 보이는 동안 따로 둔 '쓰다 만 글' — 열거나 지울 때까지 남는다 */
  older?: Draft
}
type Step = 1 | 2 | 3 | 4

const STEP_TITLE: Record<Step, string> = { 1: '대표님이 말씀하신 것', 2: '해 드릴 일', 3: '하는 일과 비용', 4: '제안서 한 장' }
const CHIPS_FIRST = 8

const draftKey = (id: string) => `axmvp.draft.offer.${id}`
function readDraft(id: string): Draft | null {
  try {
    const raw = JSON.parse(sessionStorage.getItem(draftKey(id)) ?? 'null') as Draft | null
    return raw && Array.isArray(raw.heard) && Array.isArray(raw.lines) ? raw : null
  } catch {
    return null
  }
}
function writeDraft(id: string, d: Draft | null) {
  try {
    if (d) sessionStorage.setItem(draftKey(id), JSON.stringify(d))
    else sessionStorage.removeItem(draftKey(id))
  } catch {
    /* 저장 공간이 없어도 창은 돈다 */
  }
}

const inputOf = (d: Draft): OfferInput => ({ heard: d.heard, terms: d.terms, voices: d.voices, results: d.results, year: d.year, lines: d.lines.map((l) => ({ name: l.name, scope: l.scope, fee: offerFeeOf(l.fee), ...everyMark(everyOfLine(l)), ...(l.span ? { span: l.span } : {}), ...(l.opt ? { opt: true as const } : {}) })) })

const inputClass = 't-body min-h-10 w-full min-w-0 rounded-(--radius-control) border border-slate-300 bg-white px-3 py-2 text-slate-800 focus:border-brand-500 focus:outline-none'

/** D-1126 걸리는 기간 — 고객이 가장 많이 묻는 것. 앞서 끝낸 같은 일의 날 수를 보고 적는다(저절로 넣지 않는다) */
function SpanField({ name, value, past, onChange }: { name: string; value: string; past?: { days: Past | null; fees: Past | null }; onChange: (v: string) => void }) {
  const days = past?.days ?? null
  const fees = past?.fees && past.fees.rows.length > 1 ? past.fees : null
  const word = days ? spanWord(days.mid) : ''
  return (
    <span className="flex flex-col gap-1">
      <span className="flex flex-wrap items-center gap-2">
        <label className="t-sub inline-flex items-center gap-2 whitespace-nowrap text-slate-600">
          걸리는 기간
          <input value={value} maxLength={SPAN_MAX} aria-label={`${name} 걸리는 기간`} placeholder="6주(선택)" onChange={(e) => onChange(e.target.value)} className={`${inputClass} !w-32`} data-testid="offer-span" />
        </label>
        {word && word !== value.trim() && (
          <Chip on={false} testId="offer-span-past" onClick={() => onChange(word)}>
            {word} 넣기
          </Chip>
        )}
      </span>
      {(days || fees) && (
        <span className="t-meta break-keep text-slate-500" data-testid="offer-past">
          {[days ? `${pastDaysText(days)} 걸렸어요` : '', fees ? `${pastFeesText(fees, (n) => offerFeeText(n))}이에요` : ''].filter(Boolean).join(' · ')} — 나만 보여요
        </span>
      )}
      {value.trim() !== '' && !spanOf(value) && (
        <span className="t-meta break-keep text-slate-500" data-testid="offer-span-note">
          종이에는 적은 그대로 들어가요. '6주 · 두 달' 처럼 적으면 계약할 때 목표일도 잡혀요.
        </span>
      )}
    </span>
  )
}

function Chip({ on, onClick, children, testId }: { on: boolean; onClick: () => void; children: ReactNode; testId: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      data-testid={testId}
      className={`tap t-sub min-h-10 rounded-full border px-3 font-semibold break-keep [overflow-wrap:anywhere] ${on ? 'border-brand-600 text-brand-700' : 'border-slate-300 text-slate-600 hover:border-slate-400'}`}
    >
      {on && <span aria-hidden="true">✓ </span>}
      {children}
    </button>
  )
}

/** 직접 적어 넣기 — Enter 로도. 적은 글은 창이 들고 있다(못 넣으면 글이 남는다) */
function AddRow({ label, placeholder, max, text, onText, onAdd, testId }: { label: string; placeholder: string; max: number; text: string; onText: (text: string) => void; onAdd: () => void; testId: string }) {
  const add = () => {
    if (text.trim()) onAdd()
  }
  return (
    <div className="flex items-center gap-2">
      <input
        value={text}
        maxLength={max}
        aria-label={label}
        placeholder={placeholder}
        onChange={(e) => onText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
          e.preventDefault()
          add()
        }}
        className={inputClass}
        data-testid={testId}
      />
      <Button variant="secondary" size="sm" onClick={add} disabled={!text.trim()} data-testid={`${testId}-add`}>
        <Plus aria-hidden="true" className="size-4" /> 넣기
      </Button>
    </div>
  )
}

const ymd = (d: string) => (d ? `${d.slice(0, 4)}. ${Number(d.slice(5, 7))}. ${Number(d.slice(8, 10))}.` : '')

export function OfferDocument({ d, printing }: { d: OfferDoc; printing?: boolean }) {
  const H = ({ children }: { children: string }) => <h3 className="mt-5 mb-2 border-b border-slate-300 pb-1 text-[1rem] font-bold text-slate-900">{children}</h3>
  return (
    <article className={printing ? 'px-8 py-6' : ''} data-testid={printing ? 'offer-print' : 'offer-preview'}>
      <header className="flex flex-wrap items-end justify-between gap-2 border-b-2 border-brand-700 pb-2">
        <h2 className="min-w-0 text-[1.5rem] font-bold break-keep text-slate-900 [overflow-wrap:anywhere]">{d.companyName} 제안서</h2>
        <p className="text-[0.875rem] text-slate-600">{ymd(d.today)}</p>
      </header>

      {d.heard.length > 0 && (
        <>
          <H>대표님이 말씀하신 것</H>
          <ul className="flex flex-col gap-1 pl-5" data-testid="offer-doc-heard">
            {d.heard.map((h) => (
              <li key={h} className="avoid-break list-disc text-[0.9375rem] break-keep text-slate-800 [overflow-wrap:anywhere]">
                {h}
              </li>
            ))}
          </ul>
        </>
      )}

      <H>해 드릴 일</H>
      <ol className="flex flex-col gap-2" data-testid="offer-doc-lines">
        {d.lines.map((l, i) => (
          <li key={l.name} className="avoid-break flex min-w-0 items-start gap-3 rounded-[10px] border border-slate-200 bg-white px-3 py-2.5">
            <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-700 text-[0.9375rem] font-bold text-white">
              {i + 1}
            </span>
            <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              <b className="min-w-0 text-[1rem] break-keep text-slate-900 [overflow-wrap:anywhere]">{l.name}</b>
              <span className="text-[1rem] font-bold whitespace-nowrap text-slate-900 tabular-nums">{offerFeeText(l.fee, l)}</span>
              {l.scope && <span className="w-full text-[0.9375rem] break-keep text-slate-700 [overflow-wrap:anywhere]">{l.scope}</span>}
              {l.span && <span className="w-full text-[0.9375rem] break-keep text-slate-600 [overflow-wrap:anywhere]" data-testid="offer-doc-span">{spanSay(l.span)}</span>}
            </span>
          </li>
        ))}
      </ol>
      {(d.lines.length > 1 || d.terms) && (
        <div className="avoid-break mt-3 flex flex-col gap-0.5" data-testid="offer-doc-total">
          {d.lines.length > 1 && (
            <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-[1rem] text-slate-900">
              <span className="font-semibold">합계</span>
              <b className="text-[1.125rem] tabular-nums">{offerTotalText(d)}</b>
            </p>
          )}
          {d.terms && <p className="text-[0.9375rem] break-keep text-slate-700 [overflow-wrap:anywhere]">비용 조건 — {d.terms}</p>}
        </div>
      )}

      {d.extra.length > 0 && (
        <>
          <H>원하시면 더 해 드릴 일</H>
          <ul className="flex flex-col gap-2" data-testid="offer-doc-extra">
            {d.extra.map((l) => (
              <li key={l.name} className="avoid-break flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 rounded-[10px] border border-slate-200 bg-white px-3 py-2">
                <b className="min-w-0 text-[0.9375rem] break-keep text-slate-900 [overflow-wrap:anywhere]">{l.name}</b>
                <span className="text-[0.9375rem] font-semibold whitespace-nowrap text-slate-900 tabular-nums">{offerFeeText(l.fee, l)}</span>
                {l.scope && <span className="w-full text-[0.9375rem] break-keep text-slate-700 [overflow-wrap:anywhere]">{l.scope}</span>}
                {l.span && <span className="w-full text-[0.9375rem] break-keep text-slate-600 [overflow-wrap:anywhere]">{spanSay(l.span)}</span>}
              </li>
            ))}
          </ul>
          <p className="avoid-break mt-1 text-[0.875rem] break-keep text-slate-600">위 비용에는 들어 있지 않습니다. 지금 정하지 않으셔도 됩니다.</p>
        </>
      )}

      {d.year.rows.length > 0 && (
        <>
          <H>{d.year.title}</H>
          <ul className="flex flex-col gap-1" data-testid="offer-doc-year">
            {d.year.rows.map((r) => (
              <li key={r.key} className="avoid-break flex gap-3 text-[0.9375rem] text-slate-800">
                <b className="w-[5.25rem] shrink-0 break-keep tabular-nums">{r.when}</b>
                <span className="min-w-0 break-keep [overflow-wrap:anywhere]">{r.text}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      {d.results.length > 0 && (
        <>
          <H>지금까지 함께한 결과</H>
          <ul className="flex flex-col gap-1" data-testid="offer-doc-results">
            {d.results.map((x) => (
              <li key={x} className="avoid-break text-[0.9375rem] break-keep text-slate-800 [overflow-wrap:anywhere]">
                · {x}
              </li>
            ))}
          </ul>
        </>
      )}

      {d.voices.length > 0 && (
        <>
          <H>먼저 함께한 분의 말씀</H>
          <ul className="flex flex-col gap-2" data-testid="offer-doc-voices">
            {d.voices.map((v) => (
              <li key={v.text} className="avoid-break rounded-[10px] border border-slate-200 bg-white px-3 py-2.5 text-[0.9375rem] break-keep text-slate-800 [overflow-wrap:anywhere]">
                “{v.text}”<span className="mt-0.5 block text-[0.875rem] text-slate-600">- {v.who}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      {d.asks.length > 0 && (
        <>
          <H>보내 주실 자료</H>
          <ul className="flex flex-col gap-1" data-testid="offer-doc-asks">
            {d.asks.map((a) => (
              <li key={a.label} className="avoid-break text-[0.9375rem] break-keep text-slate-800 [overflow-wrap:anywhere]">
                ☐ <b>{a.label}</b>
                {a.by && <span className="text-slate-600"> — {a.by}까지</span>}
              </li>
            ))}
          </ul>
        </>
      )}

      <H>이렇게 진행합니다</H>
      <ol className="flex flex-col gap-1 pl-5">
        {d.steps.map((s) => (
          <li key={s} className="list-decimal text-[0.9375rem] break-keep text-slate-800">
            {s}
          </li>
        ))}
      </ol>

      <footer className="mt-6 flex flex-col gap-0.5 border-t border-slate-200 pt-2 text-[0.875rem] text-slate-600">
        <p className="break-keep">※ {d.note}</p>
        <p className="mt-1 font-semibold break-keep text-slate-800 [overflow-wrap:anywhere]" data-testid="offer-doc-sender">
          {[d.sender.line, d.sender.phone].filter(Boolean).join(' · ')}
        </p>
        {d.sender.intro && <p className="break-keep [overflow-wrap:anywhere]">{d.sender.intro}</p>}
      </footer>
    </article>
  )
}

export function OfferSheet({
  record,
  records,
  today,
  onSave,
  onHanded,
  onContract,
  onQuote,
  onClose,
  toast,
}: {
  /** D-1124 같은 내용을 견적서 한 장으로 */
  onQuote?: () => void
  record: ClientOpsRecord
  /** 앞서 내가 쓴 항목 · 금액을 이어 채우려고(없으면 이 업체 것만) */
  records: readonly ClientOpsRecord[]
  today: string
  /** 업체 기록에 저장 — 됐으면 true */
  onSave: (input: OfferInput) => Promise<boolean>
  /** 인쇄 · 복사한 뒤 — '반응 확인' 할 일을 넣고 알림 끝에 붙일 말 */
  onHanded: (names: string[]) => Promise<string>
  /** 계약 완료 창으로 */
  onContract: () => void
  onClose: () => void
  toast: (message: string) => void
}) {
  const brand = useBrandProfile()
  const line = useSenderLine()
  const [heardBase] = useState(() => offerHeard(record))
  const saved = savedOffer(record)
  const savedJson = saved ? JSON.stringify(cleanOffer({ heard: saved.heard ?? [], lines: saved.lines ?? [], terms: saved.terms ?? '', voices: saved.voices, results: saved.results, year: saved.year })) : ''
  const [first] = useState(() => {
    const kept = readDraft(record.id)
    const fits = !!kept && (kept.base ?? '') === savedJson
    const fresh: Draft = saved
      ? { heard: saved.heard ?? [], terms: saved.terms ?? '', voices: saved.voices ?? [], results: saved.results ?? [], year: saved.year ?? [], lines: (saved.lines ?? []).map((l) => ({ name: l.name, scope: l.scope, fee: l.fee ? String(l.fee) : '', ...everyMark(everyOfLine(l)), ...(l.span ? { span: l.span } : {}), ...(l.opt ? { opt: true as const } : {}) })) }
      : { heard: heardBase.said, terms: '', lines: [] }
    return { draft: fits ? kept : fresh, stale: fits ? (kept.older ?? null) : kept }
  })
  const [d, setDraft] = useState<Draft>(first.draft)
  // 이 기기에 쓰던 글이 있는데 그 뒤 저장 · 계약이 있었다 — 저장된 것을 먼저 보이고 쓰던 글은 누르면
  const [stale, setStale] = useState<Draft | null>(first.stale)
  const clean = useMemo(() => cleanOffer(inputOf(d)), [d])
  const isSaved = savedJson !== '' && JSON.stringify(clean) === savedJson
  const typed = !!(d.typedHeard?.trim() || d.typedLine?.trim())
  const [step, setStep] = useState<Step>(() => (isSaved && !typed ? 4 : 1))
  const [busy, setBusy] = useState(false)
  // [저장하고 보기] 자리에 [카톡 글] · [인쇄] 가 온다 — 두 번 누른 것이 복사 · 인쇄로 이어지지 않게 반 초 꺼 둔다
  const [settling, setSettling] = useState(false)
  const show = () => {
    setSettling(true)
    setStep(4)
  }
  useEffect(() => {
    if (!settling) return
    const t = window.setTimeout(() => setSettling(false), 500)
    return () => window.clearTimeout(t)
  }, [settling])
  const [more, setMore] = useState(false)
  const set = (patch: Partial<Draft>) => {
    const next = { ...d, ...patch, base: savedJson }
    setDraft(next)
    writeDraft(record.id, { ...next, older: stale ?? undefined })
  }
  /** 쓰다 만 글 열기 — 지금 고치던 글이 있으면 자리를 바꿔 둘 다 남긴다 */
  const openStale = () => {
    if (!stale) return
    const { older: _, ...old } = stale
    const next = { ...old, base: savedJson }
    const mine = isSaved || d === first.draft ? null : d
    setStale(mine)
    setDraft(next)
    writeDraft(record.id, { ...next, older: mine ?? undefined })
    setStep(1)
  }
  const dropStale = () => {
    setStale(null)
    writeDraft(record.id, isSaved && !typed ? null : { ...d, base: savedJson, older: undefined })
  }
  // 저장된 것과 같아지면 이 탭에 남긴 것은 지운다(다음에 열면 저장된 것부터)
  useEffect(() => {
    if (isSaved && !typed) writeDraft(record.id, stale)
  }, [isSaved, typed, stale, record.id])

  const chips = useMemo(() => offerChips(record, records, SERVICES.map((s) => (isCustomServiceKey(s.key) ? s.label : s.shortLabel))), [record, records])
  // D-1126 내가 앞서 한 같은 일이 며칠 걸렸고 얼마였나 — 기록이 없으면 아무 말도 하지 않는다
  const lineNames = d.lines.map((l) => l.name).join('|')
  const pasts = useMemo(() => new Map(lineNames.split('|').map((n) => [n, { days: pastDays(records, n, record.id), fees: pastFees(records, n, 0, record.id) }])), [lineNames, records, record.id])
  const nameKey = (n: string) => n.replace(/\s+/g, '')
  const has = (name: string) => d.lines.some((l) => nameKey(l.name) === nameKey(name))
  const newLine = (name: string): DraftLine => {
    const was = chips.find((c) => nameKey(c.name) === nameKey(name))
    return { name, scope: was?.scope ?? '', fee: was?.fee ? String(was.fee) : '', ...everyMark(everyOfLine(was ?? {})), ...(was?.span ? { span: was.span } : {}), ...(was?.fee || was?.scope ? { past: true } : {}) }
  }
  const toggleLine = (name: string) => {
    if (has(name)) {
      const left = d.lines.filter((l) => nameKey(l.name) !== nameKey(name))
      // 꼭 해 드릴 일이 하나도 안 남으면 맨 앞 것을 해 드릴 일로(종이와 화면이 다르지 않게)
      return set({ lines: left.some((l) => !l.opt) ? left : left.map((l, i) => (i === 0 ? { ...l, opt: undefined } : l)) })
    }
    if (d.lines.length >= OFFER_LINES_MAX) return toast(`한 장에는 ${OFFER_LINES_MAX}가지까지 담아요`)
    set({ lines: [...d.lines, newLine(name)] })
  }
  /** 직접 적기 칸의 글을 넣는다 — 자리가 없으면 글을 남기고 false */
  const addTyped = (kind: 'typedHeard' | 'typedLine', then?: Step): boolean => {
    const text = (d[kind] ?? '').trim()
    if (kind === 'typedHeard') {
      const dup = d.heard.includes(text)
      if (text && !dup && d.heard.length >= OFFER_HEARD_MAX) {
        toast(`말씀하신 것은 ${OFFER_HEARD_MAX}가지까지 담아요`)
        return false
      }
      if (text) set({ typedHeard: '', heard: dup ? d.heard : [...d.heard, text] })
    } else {
      const dup = has(text)
      if (text && !dup && d.lines.length >= OFFER_LINES_MAX) {
        toast(`한 장에는 ${OFFER_LINES_MAX}가지까지 담아요`)
        return false
      }
      if (text) set({ typedLine: '', lines: dup ? d.lines : [...d.lines, newLine(text)] })
    }
    if (then) setStep(then)
    return true
  }
  const patchLine = (i: number, patch: Partial<DraftLine>) => set({ lines: d.lines.map((l, n) => (n === i ? { ...l, ...patch } : l)) })
  /** D-1119 원하시면 더 해 드릴 일로 — 꼭 해 드릴 일이 하나는 남아야 한다 */
  const toggleOpt = (i: number) => {
    if (!d.lines[i].opt && d.lines.filter((l) => !l.opt).length <= 1) return toast('꼭 해 드릴 일이 하나는 있어야 해요')
    patchLine(i, { opt: d.lines[i].opt ? undefined : true })
  }
  // D-1118 비용 때문에 멈춘 곳이면 작게 다시 내미는 길을 알려 준다
  const tooMuch = !!record.sales?.stopWhy?.picks.includes('cost') && d.lines.length > 1 && !d.lines.some((l) => l.opt)
  const toggleHeard = (h: string) => {
    if (d.heard.includes(h)) return set({ heard: d.heard.filter((x) => x !== h) })
    if (d.heard.length >= OFFER_HEARD_MAX) return toast(`말씀하신 것은 ${OFFER_HEARD_MAX}가지까지 담아요`)
    set({ heard: [...d.heard, h] })
  }

  const sender = { line, phone: brand.profile.phone, intro: brand.profile.intro }
  // D-1058 허락받은 다른 고객의 후기 — 고른 것도 볼 때마다 지금 기록에서(그 사이 허락을 거두었으면 빠진다)
  const chosen = useMemo(() => pickVoices(records, d.voices, record.id), [records, d.voices, record.id])
  // D-1099 함께한 결과 — 숫자는 저장하지 않고 지금 기록에서
  const workNames = d.lines.map((l) => l.name).join('|')
  const results = useMemo(() => (d.results?.length ? pickTrack(trackItems(records, { for: record, works: workNames.split('|').filter(Boolean), keep: d.results }), d.results).map((x) => x.text) : []), [records, record, workNames, d.results])
  const doc = buildOfferDoc(record, inputOf(d), today, sender, chosen, results)
  const sum = sumText(doc)
  const memo = record.sales?.meetings?.find((m) => m.text.trim())?.text.trim() ?? ''
  const heardChips = [...new Set([...heardBase.said, ...(heardBase.mine ? [heardBase.mine] : []), ...d.heard])]
  // 고른 것은 목록 앞쪽에 없어도 늘 보이게
  const shownChips = [...chips.filter((c, i) => more || i < CHIPS_FIRST || has(c.name)).map((c) => c.name), ...d.lines.map((l) => l.name).filter((n) => !chips.some((c) => nameKey(c.name) === nameKey(n)))]

  const noLine = step === 2 && d.lines.length === 0 && !d.typedLine?.trim()

  const saveAndShow = async () => {
    if (busy) return
    if (isSaved) return show()
    setBusy(true)
    try {
      if (await onSave(inputOf(d))) {
        writeDraft(record.id, stale)
        show()
      }
    } finally {
      setBusy(false)
    }
  }
  const handed = async (did: string) => {
    const note = await onHanded(mainLines(clean.lines).map((l) => l.name))
    toast(`${did}${note}`)
  }
  const copy = async () => {
    if (busy || settling) return
    if (!(await copyText(offerKakao(doc)))) return toast('복사하지 못했어요 — 다시 눌러 주세요')
    setBusy(true)
    try {
      await handed('제안서 글을 복사했어요 — 카톡에 붙여 넣으세요')
    } finally {
      setBusy(false)
    }
  }
  const smsOpened = async () => {
    setBusy(true)
    try {
      await handed('문자 앱에 제안서 글을 담았어요')
    } finally {
      setBusy(false)
    }
  }
  const print = async () => {
    if (busy || settling) return
    setBusy(true)
    try {
      // 인쇄 창을 먼저 — 할 일 넣기를 기다리게 하지 않는다
      window.print()
      await handed('인쇄 창을 열었어요')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Modal
        open
        size="lg"
        title={`${record.companyName} 제안서`}
        headerAction={step === 4 ? <ShowPaperButton company={record.companyName} title="제안서" /> : undefined}
        onClose={() => {
          if (!busy) onClose()
        }}
        footer={
          step === 4 ? (
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => setStep(2)} disabled={busy} data-testid="offer-edit">
                고치기
              </Button>
              <Button variant="secondary" onClick={() => void copy()} disabled={busy || settling} data-testid="offer-copy">
                <Copy aria-hidden="true" className="size-4" /> 카톡 글
              </Button>
              {!busy && !settling && <SmsButton phone={record.contactPhone} text={offerKakao(doc)} name={record.companyName} onOpen={() => void smsOpened()} testId="offer-sms" />}
              <Button variant="primary" onClick={() => void print()} disabled={busy || settling} data-testid="offer-print-button">
                <Printer aria-hidden="true" className="size-4" /> 인쇄 · PDF
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap justify-end gap-2">
              {step > 1 && (
                <Button variant="secondary" onClick={() => setStep((step - 1) as Step)} disabled={busy} data-testid="offer-back">
                  이전
                </Button>
              )}
              {step < 3 ? (
                <Button variant="primary" onClick={() => addTyped(step === 1 ? 'typedHeard' : 'typedLine', (step + 1) as Step)} disabled={noLine} data-testid="offer-next">
                  {noLine ? '해 드릴 일을 고르세요' : '다음'}
                </Button>
              ) : (
                <Button variant="primary" onClick={() => void saveAndShow()} disabled={busy || clean.lines.length === 0} data-testid="offer-save">
                  {busy ? '저장 중…' : '저장하고 보기'}
                </Button>
              )}
            </div>
          )
        }
      >
        <div className="flex flex-col gap-3" data-testid="offer-sheet" data-step={step}>
          <p className="t-card font-semibold break-keep text-slate-900">
            <span className="t-sub mr-1.5 font-semibold text-slate-500 tabular-nums">{step}/4</span>
            {STEP_TITLE[step]}
          </p>

          {/* 저장하는 동안은 못 고친다 — 고친 글이 종이에만 나가고 기록에는 안 남는 일이 없게 */}
          <fieldset disabled={busy} className="flex min-w-0 flex-col gap-3">

          {stale && (
            <p className="t-sub break-keep text-slate-600" data-testid="offer-stale">
              이 기기에 쓰다 만 글이 있어요 — 그 뒤에 {saved ? '저장된 제안서를 보이고 있어요.' : '계약이나 저장이 있었어요.'}{' '}
              <button
                type="button"
                className="tap min-h-10 font-semibold text-brand-700 hover:underline"
                onClick={openStale}
              >
                쓰던 글 열기
              </button>
              {' · '}
              <button type="button" className="tap min-h-10 font-semibold text-slate-600 hover:underline" onClick={dropStale}>
                지우기
              </button>
            </p>
          )}

          {step === 1 && (
            <>
              <p className="t-sub break-keep text-slate-600">{heardChips.length ? '제안서 맨 위에 넣을 것만 남기세요.' : '상담 때 들은 고민을 적으면 제안서 맨 위에 들어가요. 없으면 다음으로.'}</p>
              {heardChips.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {heardChips.map((h) => (
                    <Chip key={h} on={d.heard.includes(h)} onClick={() => toggleHeard(h)} testId="offer-heard-chip">
                      {h}
                    </Chip>
                  ))}
                </div>
              )}
              <AddRow label="말씀하신 것 직접 적기" placeholder="예: 운영자금이 필요하심" max={OFFER_SCOPE_MAX} text={d.typedHeard ?? ''} onText={(t) => set({ typedHeard: t })} onAdd={() => addTyped('typedHeard')} testId="offer-heard-input" />
              {memo && (
                <p className="t-meta line-clamp-4 break-keep text-slate-500 [overflow-wrap:anywhere]" data-testid="offer-memo">
                  지난 미팅 메모(제안서에는 안 들어가요) — {memo}
                </p>
              )}
            </>
          )}

          {step === 2 && (
            <>
              <p className="t-sub break-keep text-slate-600">제안할 것을 누르거나 직접 적으세요.</p>
              <div className="flex flex-wrap gap-1.5" data-testid="offer-chips">
                {shownChips.map((n) => (
                  <Chip key={n} on={has(n)} onClick={() => toggleLine(n)} testId="offer-line-chip">
                    {n}
                  </Chip>
                ))}
                {!more && chips.length > CHIPS_FIRST && (
                  <button type="button" onClick={() => setMore(true)} data-testid="offer-chips-more" className="tap t-sub min-h-10 px-2 font-semibold text-brand-700 hover:underline">
                    더 보기
                  </button>
                )}
              </div>
              <AddRow label="해 드릴 일 직접 적기" placeholder="예: 취업규칙 정비" max={OFFER_NAME_MAX} text={d.typedLine ?? ''} onText={(t) => set({ typedLine: t })} onAdd={() => addTyped('typedLine')} testId="offer-line-input" />
            </>
          )}

          {step === 3 && (
            <>
              <p className="t-sub break-keep text-slate-600">금액을 비우면 '금액 협의' 로 들어가요.{d.lines.length > 1 ? " '원하시면' 을 켠 일은 합계에서 빼고 따로 적어요." : ''}</p>
              {tooMuch && (
                <p className="t-sub break-keep text-slate-800" data-testid="offer-lighter">
                  지난번에 비용이 부담된다고 하셨어요 — 꼭 할 일만 남기고 나머지는 '원하시면' 을 켜 보세요.
                </p>
              )}
              <ul className="flex flex-col gap-2">
                {d.lines.map((l, i) => (
                  <li key={l.name} className="flex flex-col gap-1.5 rounded-(--radius-control) border border-slate-200 bg-white p-3" data-testid="offer-line">
                    <span className="flex items-center justify-between gap-2">
                      <b className="t-body min-w-0 break-keep text-slate-900 [overflow-wrap:anywhere]">{l.name}</b>
                      <button type="button" aria-label={`${l.name} 빼기`} onClick={() => toggleLine(l.name)} className="tap flex size-10 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100">
                        <X aria-hidden="true" className="size-4" />
                      </button>
                    </span>
                    <input value={l.scope} maxLength={OFFER_SCOPE_MAX} aria-label={`${l.name} 어디까지 해 드리는지`} placeholder="어디까지 해 드리는지 한 줄(선택)" onChange={(e) => patchLine(i, { scope: e.target.value, past: l.fee ? l.past : false })} className={inputClass} data-testid="offer-scope" />
                    <span className="flex flex-wrap items-center gap-2">
                      <input
                        value={l.fee ? Number(l.fee).toLocaleString('ko-KR') : ''}
                        inputMode="numeric"
                        aria-label={`${l.name} 금액(만원)`}
                        placeholder="금액"
                        onChange={(e) => patchLine(i, { fee: String(offerFeeOf(e.target.value) ?? ''), past: false })}
                        className={`${inputClass} !w-32 text-right tabular-nums`}
                        data-testid="offer-fee"
                      />
                      <span className="t-sub text-slate-600">만원</span>
                      <Chip on={!!l.monthly} testId="offer-monthly" onClick={() => patchLine(i, { monthly: l.monthly ? undefined : true, every: undefined, span: undefined })}>
                        매달
                      </Chip>
                      {l.monthly && <EverySelect value={everyOfLine(l) || 1} label={`${l.name} 얼마마다`} onChange={(e) => patchLine(i, { monthly: undefined, every: undefined, ...everyMark(e) })} />}
                      {d.lines.length > 1 && (
                        <Chip on={!!l.opt} testId="offer-opt" onClick={() => toggleOpt(i)}>
                          원하시면
                        </Chip>
                      )}
                      {l.past && <span className="t-meta break-keep text-slate-500">{l.fee ? '앞서 쓴 금액이에요' : '앞서 쓴 글이에요'} — 맞는지 보세요</span>}
                    </span>
                    {!l.monthly && <SpanField name={l.name} value={l.span ?? ''} past={pasts.get(l.name)} onChange={(v) => patchLine(i, { span: v || undefined })} />}
                  </li>
                ))}
              </ul>
              {sum !== '' && (
                <p className="t-body flex items-baseline justify-between gap-2 text-slate-700">
                  합계 <b className="text-slate-900 tabular-nums" data-testid="offer-sum">{sum}</b>
                </p>
              )}
              <div className="flex flex-col gap-1.5">
                <span className="t-sub font-semibold text-slate-700">비용 조건(선택)</span>
                <div className="flex flex-wrap gap-1.5">
                  {OFFER_TERMS.map((t) => (
                    <Chip key={t} on={d.terms.includes(t)} testId="offer-term-chip" onClick={() => set({ terms: toggleTerm(d.terms, t) })}>
                      {t}
                    </Chip>
                  ))}
                </div>
                <input value={d.terms} maxLength={OFFER_TERMS_MAX} aria-label="비용 조건" placeholder="직접 적어도 돼요" onChange={(e) => set({ terms: e.target.value })} className={inputClass} data-testid="offer-terms" />
              </div>
              <Suspense fallback={null}>
                <OfferYearPicker record={record} today={today} monthly={d.lines.some((l) => l.monthly && !l.opt)} picked={d.year ?? []} onPicked={(rows) => set({ year: rows })} />
              </Suspense>
              <TrackPicker records={records} client={record} works={d.lines.map((l) => l.name)} picked={d.results ?? []} onPicked={(keys) => set({ results: keys })} />
              <VoicePicker records={records} except={record.id} works={d.lines.map((l) => l.name)} picked={d.voices ?? []} onPicked={(keys) => set({ voices: keys })} />
            </>
          )}

          {step === 4 && (
            <>
              <p className="t-sub break-keep text-slate-600" data-testid="offer-saved-note">
                업체 기록에 저장했어요. 인쇄하거나 복사하면 3일 뒤 '영업 제안 반응 확인' 이 할 일에 들어가요.
              </p>
              {tooMuch && (
                <p className="t-sub break-keep text-slate-800" data-testid="offer-lighter-go">
                  지난번에 비용이 부담된다고 하셨어요 —{' '}
                  <button type="button" onClick={() => setStep(3)} className="tap inline-flex min-h-10 items-center font-semibold text-brand-700 hover:underline">
                    꼭 할 일만 남기기
                  </button>
                </p>
              )}
              {brand.loaded && !brand.profile.phone && (
                <p className="t-sub break-keep text-slate-600" data-testid="offer-no-phone">
                  연락처가 비어 있어요 —{' '}
                  <Link to="/me" className="font-semibold text-brand-700 hover:underline">
                    내 정보에 적기
                  </Link>
                </p>
              )}
              <div className="rounded-(--radius-control) border border-slate-200 bg-white p-4">
                <OfferDocument d={doc} />
              </div>
              <p className="t-sub flex flex-wrap items-center gap-x-2 gap-y-1 break-keep text-slate-600">
                하기로 하셨으면
                <Button variant="secondary" size="sm" onClick={onContract} disabled={busy} data-testid="offer-contract">
                  계약 완료 창 열기
                </Button>
                {onQuote && (
                  <Button variant="secondary" size="sm" onClick={onQuote} disabled={busy} data-testid="offer-quote" data-guide="fn-bill">
                    견적서로 뽑기
                  </Button>
                )}
              </p>
            </>
          )}
          </fieldset>
        </div>
      </Modal>
      {step === 4 &&
        createPortal(
          <div className="print-document print-solo hidden bg-white text-slate-900 print:block" aria-hidden="true">
            <OfferDocument d={doc} printing />
          </div>,
          document.body,
        )}
    </>
  )
}
