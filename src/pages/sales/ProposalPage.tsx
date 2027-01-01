/**
 * 영업 관리 › 상품·제안 (D-114 3단계).
 *
 * 기업컨설팅 OS 의 '상품 관리' · '제안서 초안' · '견적/업무범위서' · '월납 제안' · '계약 준비' 를 고객 관리 한 장부 위로.
 *  - 고객 제안: 고객을 고르면 추천 상품 3이 먼저 골라져 있다 → 더 고르기 → 합계 · 기간 → 문서(제안서 공유용/내부용 · 업무범위서 · 견적 카톡 · 상황별 카톡 · 자료 요청)
 *    → 월납 제안(84개월 단순 시뮬레이션 · 직전년도 순이익 대비 적정성) → 제안 상태 저장 → 계약 준비 체크 → 계약 완료(수금 항목 자동)
 *  - 상품표: 40종 · 8분류 · 원본 가격 그대로(D-114 ④). 가격을 고치면 고친 값만 따로 저장(원본 값 되돌리기 가능).
 * 모두 규칙 계산 · 문구 틀이다(LLM 호출 없음). 문구 · 가격 · 기준 값은 원본 그대로.
 */

import { LoadFailed } from '../../components/ui/LoadFailed'
import { useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { fromState } from '../../lib/navFrom'
import { savedBook } from '../../lib/savedBook'
import { useDraftState } from '../../lib/useSessionDraft'
import { pickVoices, voiceLine } from '../../services/clientReviews'
import { VoicePicker } from '../../components/sales/VoicePicker'
import { useSubsidyBooks } from '../../components/ops/useSubsidyBook'
import { TrackPicker } from '../../components/sales/TrackPicker'
import { pickTrack, trackItems } from '../../services/trackRecord'
import { ChevronDown, ChevronRight, FileSignature, PackageSearch, Search } from 'lucide-react'
import { WorkspaceScope } from '../../components/workspace/WorkspaceScope'
import { useToast } from '../../components/ui/toastContext'
import { Badge, Disclosure, MetricTile, ScreenTitle, Surface, type Tone } from '../../components/ui/primitives'
import { HelpHeading } from '../../components/ui/fold'
import { HandToAssistant } from '../../components/assistant/HandToAssistant'
import { polishAsk } from '../../services/assistant/handTo'
import { Button } from '../../components/ui/Button'
import { SalesTabs } from '../../components/sales/SalesTabs'
import { CopyButton, PillList, StageBadge } from '../../components/sales/salesParts'
import { rampAt } from '../../components/sales/salesColor'
import { useJudgedOffers } from '../../components/sales/useJudgedOffers'
import type { JudgedOffer } from '../../services/salesEngine'
import { useCurrentUser, useOrgName } from '../../components/layout/useCurrentUser'
import { listClients, saveClient } from '../../services/clientOpsService'
import { loadCatalog, saveCatalogItem } from '../../services/catalogPrices'
import { ensureOfferFollow, followNote, settleOfferFollow } from '../../services/pitchFollow'
import { salesStageOf, stageReached } from '../../services/salesPipeline'
import { SALES_PATH_INFO } from '../../services/salesPath'
import { amountText, catalogWithPrices, cleanKinds, cleanPrices, feeSplit, feeSum, FEE_KIND_LABEL, kindOf, toProposalItem, withContractPrep, withProposal, type FeeKind } from '../../services/salesOffer'
import { SALES_SIMPLE } from '../../config/salesSimple'
import { contractCloseDraft, contractSavedText, contractedNamesOf, withContractClose, type ContractCloseDraft } from '../../services/salesContract'
import { ContractCloseSheet } from '../../components/sales/ContractCloseSheet'
import {
  CONTRACT_CHECKLIST,
  PKG_CATEGORIES,
  PROPOSAL_STATES,
  REQUIRED_DOCS,
  affordability,
  buildDocRequestText,
  buildKakaoSet,
  buildProposal,
  buildQuoteText,
  buildScopeDoc,
  buildVisitReport,
  getAffordSettings,
  insuranceSim,
  manToText,
  matchPackages,
  pkgDuration,
  scopeKakaoSet,
  type SalesPackage,
} from '../../services/salesProposal'
import { AuthContext } from '../../auth/authContext'
import { useViewingPilot } from '../../auth/osAccess'
import { todayLocalDate } from '../../lib/appClock'
import { SALES_STAGE_LABEL, SALES_STAGE_ORDER, type ClientOpsRecord } from '../../types/clientOps'
import { josa } from '../../lib/josa'

const inputClass = 'mt-1 w-full rounded-(--radius-control) border border-slate-300 bg-white px-3 py-2 text-[0.9375rem] text-slate-800 focus:border-brand-500 focus:outline-none'

type DocKey = 'visit' | 'client' | 'internal' | 'scope' | 'quote' | 'kakao' | 'docs'
const ALL_DOCS: { key: DocKey; label: string }[] = [
  { key: 'visit', label: '방문 리포트' },
  { key: 'client', label: '제안서 (대표님 공유용)' },
  { key: 'internal', label: '제안서 (내부용)' },
  { key: 'scope', label: '업무범위서' },
  { key: 'quote', label: '견적 카톡' },
  { key: 'kakao', label: '상황별 카톡' },
  { key: 'docs', label: '필요 서류 · 요청 자료' },
]
/**
 * D-167: 방문 리포트 · 필요 서류(요청 자료)만 — 대표: "어차피 저렇게 보내지 않는다. 현장에서 얘기하고, 리포트를 만들어 방문하는 게 낫다."
 * 제안서 · 업무범위서 · 견적 카톡 · 상황별 카톡은 숨긴다(config/salesSimple 에서 다시 켤 수 있다).
 */
const DOCS = SALES_SIMPLE.showKakao ? ALL_DOCS : ALL_DOCS.filter((d) => d.key === 'visit' || d.key === 'docs')

/** 월납 적정성 색 — 초록/노랑/빨강을 운영 OS 의 성공 · 경고 · 위험색으로 */
const AFFORD_TONE: Record<string, Tone> = { green: 'success', yellow: 'warning', red: 'danger', none: 'neutral' }

/* ------------------------------------------------------------------ */
/* 상품표                                                               */
/* ------------------------------------------------------------------ */

function CatalogView({ catalog, prices, kinds, onSavePrice, onSaveKind }: { catalog: SalesPackage[]; prices: Record<string, number>; kinds: Record<string, FeeKind>; onSavePrice: (id: string, fee: number | null) => void; onSaveKind: (id: string, kind: FeeKind) => void }) {
  const [cat, setCat] = useState<string>('전체')
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const list = catalog.filter((p) => (cat === '전체' || p.cat === cat) && (q.trim() === '' || `${p.name} ${p.desc} ${p.fit}`.includes(q.trim())))
  return (
    <div className="flex flex-col gap-3" data-testid="catalog">
      {/* D-167: 처음 들어 있는 가격은 임의로 넣어 둔 기본값 — 우리 가격으로 고쳐 쓰도록 맨 위에 알린다 */}
      <p data-testid="catalog-default-note" className="t-sub break-keep rounded-(--radius-control) border border-slate-200 bg-white px-3.5 py-2.5 text-warning-800">
        <b>가격은 처음 넣어 둔 기본값(임의 예시)입니다.</b> 우리 회사 가격으로 고쳐 쓰세요 — 가격을 누르면 고칠 수 있습니다. 금액은 기본이 <b>보험(월납)</b>이고, 수수료인 상품은 <b>수수료</b>를 누르세요.
      </p>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="상품 분류">
        {['전체', ...PKG_CATEGORIES].map((c, ci) => (
          <button
            key={c}
            type="button"
            aria-pressed={cat === c}
            onClick={() => setCat(c)}
            className={`tap t-meta rounded-full border px-2.5 py-1 font-semibold ${cat === c ? 'border-brand-500 bg-brand-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}
          >
            {c !== '전체' && cat !== c && <span aria-hidden="true" className="ramp-dot mr-1 inline-block size-1.5 rounded-full align-middle" style={rampAt(ci - 1, PKG_CATEGORIES.length)} />}
            {c} <span className="tabular-nums opacity-75">{c === '전체' ? catalog.length : catalog.filter((p) => p.cat === c).length}</span>
          </button>
        ))}
      </div>
      <div className="relative w-full sm:max-w-md">
        <Search aria-hidden="true" className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="상품 이름 · 설명으로 찾기" aria-label="상품 검색" className="w-full rounded-(--radius-control) border border-slate-300 bg-white py-2 pr-3 pl-9 text-[0.9375rem] focus:border-brand-500 focus:outline-none" />
      </div>
      <ul className="grid gap-2 lg:grid-cols-2">
        {list.map((p) => {
          const changed = prices[p.id] !== undefined
          const kind = kindOf(p, kinds)
          return (
            <li key={p.id} className="flex flex-col gap-1 rounded-(--radius-control) border border-slate-200 bg-white p-3.5">
              <div className="flex items-start justify-between gap-2">
                <span className="t-body min-w-0 font-bold text-slate-900">{p.name}</span>
                {editing === p.id ? (
                  <span className="flex shrink-0 items-center gap-1">
                    <input value={draft} inputMode="numeric" aria-label={`${p.name} 가격(만원)`} onChange={(e) => setDraft(e.target.value.replace(/[^0-9]/g, ''))} className="w-20 rounded-(--radius-control) border border-slate-300 px-2 py-1 text-right text-[0.875rem] tabular-nums focus:border-brand-500 focus:outline-none" />
                    <span className="t-meta text-slate-500">만원</span>
                    <Button size="sm" variant="primary" onClick={() => { onSavePrice(p.id, draft === '' ? null : Number(draft)); setEditing(null) }}>저장</Button>
                  </span>
                ) : (
                  <button type="button" onClick={() => { setEditing(p.id); setDraft(String(p.fee)) }} className="t-sub shrink-0 font-semibold text-slate-800 tabular-nums hover:text-brand-700" aria-label={`${p.name} 가격 고치기`}>
                    {amountText(p, kinds)}
                    {changed ? <span className="t-meta ml-1 font-semibold text-brand-700">·고침</span> : <span className="t-meta ml-1 rounded-full bg-slate-100 px-1.5 font-medium text-slate-500" data-testid="catalog-default-badge">기본값</span>}
                  </button>
                )}
              </div>
              {/* D-167: 이 금액이 수수료인지 보험인지 — 눌러서 바로 */}
              <div role="radiogroup" aria-label={`${p.name} 금액 종류`} className="flex gap-1" data-testid="catalog-kind">
                {(['insurance', 'fee'] as FeeKind[]).map((k) => (
                  <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => kind !== k && onSaveKind(p.id, k)} className={`tap t-meta rounded-full border px-2.5 py-0.5 font-semibold ${kind === k ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'}`}>
                    {FEE_KIND_LABEL[k]}
                  </button>
                ))}
              </div>
              <p className="t-meta text-slate-500"><span className="ramp-text font-semibold" style={rampAt(PKG_CATEGORIES.indexOf(p.cat), PKG_CATEGORIES.length)}>{p.cat}</span> · 기간 {pkgDuration(p)}</p>
              <p className="t-sub break-keep text-slate-700">{p.desc}</p>
              <p className="t-meta break-keep text-slate-500">맞는 고객 — {p.fit}</p>
              {changed && editing !== p.id && (
                <button type="button" onClick={() => onSavePrice(p.id, null)} className="t-meta self-start text-slate-500 hover:text-brand-700 hover:underline">
                  원본 가격으로 되돌리기
                </button>
              )}
            </li>
          )
        })}
      </ul>
      <p className="t-meta break-keep text-slate-400">설명은 기업컨설팅 OS 원본 그대로입니다. 고친 가격 · 고른 금액 종류만 따로 저장됩니다.</p>
    </div>
  )
}

/**
 * D-167: 월납 보험료 시뮬레이션 — 월납 후보를 여러 개 한 표로(총 납입 · 목적자금 · 이익 대비 적정성).
 * 순이익을 넣으면 그 회사에 맞는 '초록(적정)' 상한 근처 금액을 후보에 넣는다. 줄을 누르면 그 금액으로 채운다.
 * 계산은 원본 식(insuranceSim · affordability) 그대로 — 새 식이 없다.
 */
function MonthlySimulation({ months, rate, net, current, onPick }: { months: number; rate: number; net: number | null; current: number; onPick: (premium: number) => void }) {
  const settings = getAffordSettings(null)
  const base = [30, 50, 100, 200, 300, 500]
  // 순이익(만원)이 있으면 초록(적정) 월납 상한 근처를 더한다 — 기준은 '순이익 1억원당 월납 n만원'(원본 affordability 와 같은 식).
  // D-213: 예전에는 12로 한 번 더 나눠 상한이 12배 낮게 찍혔다(순이익 3.1억 → '80만원 · 적정 상한', 실제 상한 930만)
  const greenMonthly = net && net > 0 ? Math.max(10, Math.round(((net / 10000) * settings.greenPerEok) / 10) * 10) : null
  const candidates = [...new Set([...base, ...(greenMonthly ? [greenMonthly] : []), ...(current > 0 ? [current] : [])])].sort((a, b) => a - b)
  return (
    <div data-testid="monthly-sim" className="flex flex-col gap-1.5">
      <p className="t-sub font-semibold text-slate-700">
        시뮬레이션 <span className="t-meta font-medium text-slate-500">· {months}개월 · 환급률 {rate}%{net ? ` · 순이익 ${net.toLocaleString('ko-KR')}만원 기준` : ' · 순이익을 넣으면 적정성도 나옵니다'}</span>
      </p>
      <div className="overflow-x-auto rounded-(--radius-control) border border-slate-200">
        <table className="w-full min-w-[30rem] text-left text-[0.875rem]">
          <thead className="bg-slate-50 text-slate-500">
            <tr>
              <th className="px-3 py-2 font-semibold">월납</th>
              <th className="px-3 py-2 font-semibold">총 납입</th>
              <th className="px-3 py-2 font-semibold">목적자금({rate}%)</th>
              <th className="px-3 py-2 font-semibold">적정성</th>
            </tr>
          </thead>
          <tbody>
            {candidates.map((c) => {
              const sim = insuranceSim(c, months, rate)
              const aff = affordability(c, net, settings)
              const on = c === current
              return (
                <tr key={c} className={`border-t border-slate-100 ${on ? 'bg-brand-50' : ''}`}>
                  <td className="px-3 py-1.5">
                    <button type="button" onClick={() => onPick(c)} aria-pressed={on} className="tap flex flex-col items-start text-left font-semibold text-brand-700 tabular-nums hover:underline">
                      <span className="whitespace-nowrap">{c.toLocaleString('ko-KR')}만원</span>
                      {/* D-213: '적정 상한' 은 금액 아래 작게 — 휴대폰에서 '930만원 · 적정' / '상한' 으로 가운데 정렬돼 쪼개지던 것 */}
                      {c === greenMonthly && <span className="t-meta font-semibold whitespace-nowrap text-success-700"> 적정 상한</span>}
                    </button>
                  </td>
                  <td className="px-3 py-1.5 tabular-nums text-slate-700">{manToText(sim.total)}</td>
                  <td className="px-3 py-1.5 tabular-nums text-slate-700">{manToText(sim.base)}</td>
                  <td className={`px-3 py-1.5 font-semibold ${aff.level === 'green' ? 'text-success-700' : aff.level === 'yellow' ? 'text-warning-700' : aff.level === 'red' ? 'text-danger-700' : 'text-slate-400'}`}>{aff.hasBase ? aff.label : '—'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 고객 제안                                                            */
/* ------------------------------------------------------------------ */

function ProposalWork({
  record,
  records,
  catalog,
  kinds,
  judged,
  onSave,
  onSaveOffer,
  hiring,
}: {
  record: ClientOpsRecord
  /** 맞춤 추천의 판정(D-1010) */
  judged: readonly JudgedOffer[]
  records: ClientOpsRecord[]
  catalog: SalesPackage[]
  kinds: Record<string, FeeKind>
  onSave: (next: ClientOpsRecord, msg: string) => void | boolean | Promise<boolean>
  /** D-1011 제안 저장 — 저장한 뒤 고객에게 나간 제안이면 '영업 제안 반응 확인' 할 일까지 */
  onSaveOffer: (next: ClientOpsRecord, msg: string) => Promise<boolean>
  /** D-1102 업체마다 받은 고용지원금 — 함께한 결과에 센다 */
  hiring: ReturnType<typeof useSubsidyBooks>
}) {
  /** D-122: 계약 완료 확인 시트(받을 날 · 영업자 · 계약 방식 · 보험 · 업무까지 한 번에) */
  const [closing, setClosing] = useState<ContractCloseDraft | null>(null)
  const me = useCurrentUser()
  // D-577 '담당' 줄의 소속 — 외부 구독 고객은 내 브랜드의 회사(대표 회사 이름이 고객 문서에 나가지 않게)
  const org = useOrgName()
  const profile = { consultant: me.name, title: me.title, org }
  const today = todayLocalDate()
  const item = useMemo(() => toProposalItem(record, new Date(`${today}T00:00:00`), judged), [record, today, judged])
  const saved = record.sales?.proposal
  // D-1010 맞춤 추천과 같은 판정으로 · 이미 계약한 상품은 빼고
  const recommended = useMemo(() => matchPackages(item, catalog, contractedNamesOf(record)), [item, catalog, record])
  const grounded = recommended.filter((r) => r.grounded)

  // 고른 상품 — 저장된 제안이 있으면 그것, 없으면 근거가 있는 추천(상품표에서 참고로 채운 것은 사람이 고른다)
  const initial = useMemo(() => {
    const names = saved?.packages?.length ? saved.packages : recommended.filter((r) => r.grounded).map((r) => r.pkg.name)
    return {
      names,
      status: saved?.status ?? '제안 전',
      premium: saved?.monthly ? String(saved.monthly.premium) : '',
      months: saved?.monthly ? String(saved.monthly.months) : '84',
      rate: saved?.monthly ? String(saved.monthly.rate) : '100',
      net: saved?.monthly?.netIncome ? String(saved.monthly.netIncome) : '',
      voices: saved?.voices ?? [],
      results: saved?.results ?? [],
    }
  }, [saved, recommended])
  // D-125: 고르던 상품 · 월납 · 순이익은 이 탭에 남긴다 — 미팅 준비 탭에 다녀와도(저장 전이면) 그대로
  const [d, setD, resetD] = useDraftState(`axmvp.draft.proposal.${record.id}`, initial)
  // 저장된 제안이 바뀌었을 때만 칸을 새로 채운다 — 계약 준비 체크처럼 다른 것을 저장해도 고르던 상품은 그대로
  const savedKey = JSON.stringify(saved ?? null)
  // D-1025 저장하는 동안 · 저장이 안 됐을 때 지킬 값 — 저장이 실패하면 고르던 상품 · 월납이 저장 전 것으로 돌아갔다(미팅 준비와 같은 길)
  //   저장하는 동안에는 칸을 건드리지 않는다 — 끝난 뒤, 됐고 그 사이 더 고친 것이 없을 때만 저장된 값으로 맞춘다
  const [saving, setSaving] = useState(false)
  const [after, setAfter] = useState('')
  const [seenKey, setSeenKey] = useState(savedKey)
  if (after && !saving) {
    setAfter('')
    setSeenKey(savedKey)
    if (JSON.stringify(d) === after) resetD()
  } else if (seenKey !== savedKey && !saving) {
    setSeenKey(savedKey)
    resetD()
  }
  const [doc, setDoc] = useState<DocKey>(DOCS.some((x) => x.key === 'client') ? 'client' : 'visit')
  const [scopePkg, setScopePkg] = useState(0)
  const [addOpen, setAddOpen] = useState(false)

  // 고른 순서대로 (추천 1이 제안서 첫 줄)
  const picked = d.names.map((n) => catalog.find((p) => p.name === n)).filter((p): p is SalesPackage => p !== undefined)
  // 합계는 고른 상품 전부(계약 완료 · 수금으로 그대로 이어진다) — D-168: 월납(보험) · 수수료로 나눠 함께 보인다
  const split = feeSplit(picked, kinds)
  const sum = feeSum(picked)
  const toggle = (name: string) => setD((prev) => ({ ...prev, names: prev.names.includes(name) ? prev.names.filter((n) => n !== name) : [...prev.names, name] }))

  const premium = Number(d.premium) || 0
  const months = Number(d.months) || 84
  const rate = d.rate === '' ? 100 : Number(d.rate)
  const net = Number(d.net) || null
  const sim = premium > 0 ? insuranceSim(premium, months, rate) : null
  const aff = premium > 0 ? affordability(premium, net, getAffordSettings(null)) : null
  const docItem = { ...item, ...(premium > 0 ? { proposalMonthlyPremium: premium, proposalMonths: months, proposalRefundRate: rate } : {}), ...(net ? { netIncome: net } : {}) }

  // D-1066 허락받은 다른 고객의 후기 — 볼 때마다 지금 기록에서(그 사이 허락을 거두었으면 빠진다)
  const voices = pickVoices(records, d.voices ?? [], record.id)
  // D-1099 함께한 결과 — 숫자는 볼 때마다 지금 기록에서
  const results = d.results?.length ? pickTrack(trackItems(records, { for: record, works: picked.map((p) => p.name), keep: d.results, subsidy: hiring.books }), d.results) : []
  // 고른 결과를 아직 다 못 읽었으면 글을 내주지 않는다 — 한 줄 빠진 제안서가 복사되지 않게
  const resultsWait = !!d.results?.length && hiring.state === 'loading' && (doc === 'visit' || doc === 'client')
  const resultLines = results.map((x) => x.text)
  const docText = (() => {
    if (resultsWait) return ''
    if (picked.length === 0 && doc !== 'kakao' && doc !== 'docs' && doc !== 'visit') return ''
    switch (doc) {
      case 'visit':
        return buildVisitReport(docItem, 'client', profile, voices.map(voiceLine), resultLines)
      case 'client':
        return buildProposal(docItem, picked, 'client', profile, voices.map(voiceLine), resultLines)
      case 'internal':
        return buildProposal(docItem, picked, 'internal', profile)
      case 'scope':
        return buildScopeDoc(docItem, picked[Math.min(scopePkg, picked.length - 1)], profile)
      case 'quote':
        return buildQuoteText(docItem, picked[Math.min(scopePkg, picked.length - 1)])
      case 'kakao':
        return [...buildKakaoSet(docItem), ...(picked[0] ? scopeKakaoSet(docItem, picked[0]) : [])].map(([t, x]) => `[${t}]\n${x}`).join('\n\n')
      case 'docs':
        return buildDocRequestText(docItem)
    }
  })()

  const save = async () => {
    const sent = JSON.stringify(d)
    setSaving(true)
    const ok = await onSaveOffer(
      withProposal(record, {
        packages: picked.map((p) => p.name),
        feeManwon: sum,
        status: d.status,
        monthly: premium > 0 ? { premium, months, rate, netIncome: net } : null,
        ...(voices.length ? { voices: voices.map((v) => v.key) } : {}),
        ...(d.results?.length ? { results: d.results } : {}),
      }),
      '제안을 저장했습니다. 예상 수임료도 합계로 맞췄습니다.',
    )
    setAfter(ok ? sent : '*')
    setSaving(false)
  }

  const prep = new Set(record.sales?.contractPrep ?? [])
  const prepDone = CONTRACT_CHECKLIST.filter((c) => prep.has(c)).length
  const docsDone = REQUIRED_DOCS.filter((c) => prep.has(`서류:${c}`)).length
  const stage = salesStageOf(record)
  // D-213: 계약 고객이면 이미 계약한 상품은 추가 계약에서 뺀다(같은 돈이 두 번 잡히지 않게)
  const contracted = contractedNamesOf(record)
  const newPicked = stage === 'contracted' ? picked.filter((p) => !contracted.has(p.name)) : picked
  // D-124: 계약 준비는 3차 클로징부터(현금 · 단계별처럼 클로징을 건너뛰는 경로는 2차 미팅부터) — 그 전에는 한 줄 안내만
  const path = record.sales?.path ?? null
  const showPrep = stage === 'contracted' || stageReached(record, 'closing') || (path !== null && SALES_PATH_INFO[path].skipClosing && stageReached(record, 'm2'))

  return (
    <div className="flex flex-col gap-4">
      {!stageReached(record, 'm1done') && (
        <p data-testid="proposal-early" className="t-sub break-keep rounded-(--radius-control) border border-dashed border-slate-300 bg-slate-50 px-3.5 py-2.5 text-slate-600">
          아직 1차 미팅 전입니다. 제안은 보통 1차 미팅에서 관심사를 확인한 뒤에 만듭니다 — 미리 골라 두어도 됩니다.
        </p>
      )}
      {/* 고른 상품 */}
      <Surface className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <HelpHeading className="t-section text-slate-900">제안 상품</HelpHeading>
          <p className="t-sub text-slate-500">
            <span data-testid="proposal-count">{picked.length}개</span> · 합계 <strong data-testid="proposal-sum" className="font-bold text-slate-900 tabular-nums">{sum.toLocaleString('ko-KR')}만원</strong>
            <span data-testid="proposal-split" className="tabular-nums"> (월납 {split.insurance.toLocaleString('ko-KR')}만 · 수수료 {split.fee.toLocaleString('ko-KR')}만)</span>
          </p>
        </div>
        {/* D-167: 추천 1 · 2 · 3 을 어떻게 골랐는지 — 대표: "어떤 기준으로 들어간지 모르겠다" */}
        <details data-testid="recommend-basis" className="t-sub rounded-(--radius-control) border border-slate-200 bg-slate-50 px-3 py-2 text-slate-600">
          <summary className="sum-chev tap cursor-pointer font-semibold text-slate-700">추천 기준 보기</summary>
          <ul className="mt-1.5 flex list-disc flex-col gap-0.5 pl-5 break-keep">
            <li><b>맞춤 추천</b>(업체 화면의 먼저 제안할 것)과 같은 판정 — 대표님이 말씀하신 것 +25점 · 서류로 판정이 난 것 +22점 · 검토해 볼 것 +9점</li>
            <li>미팅에서 확인한 <b>관심사</b>와 맞는 주제 +15점</li>
            <li>고민 · 메모 · 업종에 나온 <b>낱말</b>(가지급금 · 승계 · 연구소 …) +10점</li>
            <li>대표 50세 이상 · 업력 10년 이상이면 <b>가업승계</b> +20점, 제조 · IT 업종이면 <b>연구소</b> +10점</li>
            <li>점수 높은 주제 순으로 상품표에서 맞는 상품을 골랐고, 3개가 안 되면 상품표 앞쪽 상품을 ‘참고’로 보여 줍니다(골라 두지는 않아요). 이미 계약한 상품은 빼요.</li>
          </ul>
        </details>
        {grounded.length === 0 && (
          <p data-testid="recommend-none" className="t-sub break-keep text-slate-600">아직 이 업체에 근거가 있는 추천이 없어요 — 서류를 올리거나 관심사를 적으면 나와요. 아래는 참고예요.</p>
        )}
        <ul className="grid gap-2 lg:grid-cols-3" data-testid="recommended">
          {recommended.map(({ pkg, reason, grounded: basis }, i) => {
            const on = d.names.includes(pkg.name)
            return (
              <li key={pkg.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(pkg.name)}
                  className={`flex h-full w-full flex-col gap-1 rounded-(--radius-control) border p-3 text-left ${on ? 'border-brand-400 bg-brand-50' : 'border-slate-200 bg-white hover:bg-slate-50'}`}
                >
                  <span className="t-meta inline-flex items-center gap-1.5 font-semibold ramp-text" style={rampAt(PKG_CATEGORIES.indexOf(pkg.cat), PKG_CATEGORIES.length)}>
                    <span aria-hidden="true" className="ramp-dot size-1.5 rounded-full" style={rampAt(PKG_CATEGORIES.indexOf(pkg.cat), PKG_CATEGORIES.length)} />
                    {basis ? `추천 ${i + 1}` : '참고'} · {pkg.cat}
                  </span>
                  <span className="t-sub font-bold text-slate-900">{pkg.name}</span>
                  <span className="t-meta tabular-nums text-slate-600">{amountText(pkg, kinds)} · {pkgDuration(pkg)}</span>
                  <span className="t-meta break-keep text-slate-500">{reason}</span>
                </button>
              </li>
            )
          })}
        </ul>
        {picked.filter((p) => !recommended.some((r) => r.pkg.id === p.id)).length > 0 && (
          <div>
            <p className="t-meta font-semibold text-slate-500">더 고른 것</p>
            <ul className="mt-1 flex flex-wrap gap-1.5">
              {picked.filter((p) => !recommended.some((r) => r.pkg.id === p.id)).map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => toggle(p.name)} className="tap t-meta rounded-full border border-brand-400 bg-brand-50 px-2.5 py-1 font-medium text-brand-700" aria-label={`${p.name} 빼기`}>
                    {p.name} · {p.fee}만원 ✕
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div>
          <Button variant="secondary" size="sm" onClick={() => setAddOpen((v) => !v)} aria-expanded={addOpen}>
            {addOpen ? '상품 고르기 닫기' : '상품 더 고르기 (40종)'}
          </Button>
          {addOpen && (
            <div className="mt-2 flex flex-col gap-3 rounded-(--radius-control) border border-slate-200 bg-slate-50 p-3">
              {PKG_CATEGORIES.map((c) => (
                <fieldset key={c}>
                  <legend className="t-meta font-semibold text-slate-600">{c}</legend>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {catalog.filter((p) => p.cat === c).map((p) => {
                      const on = d.names.includes(p.name)
                      return (
                        <button key={p.id} type="button" aria-pressed={on} onClick={() => toggle(p.name)} className={`tap t-meta rounded-full border px-2.5 py-1 font-medium ${on ? 'border-brand-400 bg-brand-50 text-brand-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>
                          {p.name} · {p.fee}만
                        </button>
                      )
                    })}
                  </div>
                </fieldset>
              ))}
            </div>
          )}
        </div>
      </Surface>

      {/* 문서 */}
      <Surface className="flex flex-col gap-3">
        <HelpHeading className="t-section text-slate-900">문서 · 문구</HelpHeading>
        {/* D-631 종류가 둘뿐일 때(D-167)는 일곱 칸 격자 대신 글자 폭 단추 — 좁은 칸에 갇혀 '필요 서류 · 요청 자료' 가 두 줄로 접히고 단추 높이가 커졌다 */}
        <div role="group" aria-label="문서 종류" data-testid="proposal-docs" className={DOCS.length <= 3 ? 'flex flex-wrap gap-1.5' : 'grid grid-cols-2 gap-1 sm:grid-cols-4 xl:grid-cols-7'}>
          {DOCS.map((x) => (
            <button key={x.key} type="button" aria-pressed={doc === x.key} onClick={() => setDoc(x.key)} className={`tap rounded-(--radius-control) border ${DOCS.length <= 3 ? 'px-3.5' : 'px-2'} py-2 text-[0.875rem] font-semibold break-keep ${doc === x.key ? 'border-brand-500 bg-brand-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>
              {x.label}
            </button>
          ))}
        </div>
        {(doc === 'scope' || doc === 'quote') && picked.length > 1 && (
          <label className="block max-w-md text-[0.875rem] text-slate-500">
            상품
            <select value={Math.min(scopePkg, picked.length - 1)} onChange={(e) => setScopePkg(Number(e.target.value))} className={inputClass}>
              {picked.map((p, i) => <option key={p.id} value={i}>{p.name}</option>)}
            </select>
          </label>
        )}
        {(doc === 'visit' || (doc === 'client' && picked.length > 0)) && <TrackPicker records={records} client={record} works={picked.map((p) => p.name)} picked={d.results ?? []} onPicked={(keys) => setD((x) => ({ ...x, results: keys }))} subsidy={hiring.books} note={hiring.state === 'failed' ? '고용지원금 기록은 읽지 못해 빠졌어요.' : ''} />}
        {(doc === 'visit' || (doc === 'client' && picked.length > 0)) && <VoicePicker records={records} except={record.id} works={picked.map((p) => p.name)} picked={d.voices ?? []} onPicked={(keys) => setD({ ...d, voices: keys })} />}
        {docText ? (
          <div className="relative rounded-(--radius-control) border border-slate-200 bg-slate-50">
            <div className="absolute top-2 right-2">
              <CopyButton text={docText} />
            </div>
            <pre data-testid="proposal-doc" className="t-sub max-h-[28rem] overflow-auto p-3.5 pr-20 font-[inherit] break-keep whitespace-pre-wrap text-slate-700">{docText}</pre>
          </div>
        ) : (
          <p className="t-sub text-slate-400">{resultsWait ? '함께한 결과를 읽는 중…' : '상품을 하나 이상 고르면 문서가 만들어집니다.'}</p>
        )}
        {/* D-1072 대표님께 드릴 글만 — 내부용(수임료 · 영업 포인트)과 글 묶음은 맡기지 않는다 */}
        {docText && (doc === 'visit' || doc === 'client' || doc === 'scope' || doc === 'quote') && (
          <div>
            <HandToAssistant
              label="AI로 문장 다듬기"
              testId="proposal-ai-polish"
              make={() => {
                const name = (ALL_DOCS.find((x) => x.key === doc)?.label ?? '글').replace(/\s*\(.*\)$/, '')
                return { ask: polishAsk(name), clientId: record.id, file: { name: `${record.companyName} ${name}`, text: docText } }
              }}
            />
          </div>
        )}
        {doc === 'internal' && <p className="t-meta text-warning-700">내부용 — 수임료 · 영업 포인트가 들어 있어 고객에게 보내지 않습니다.</p>}
      </Surface>

      {/* 월납 제안 */}
      <Surface className="flex flex-col gap-3" >
        <HelpHeading className="t-section text-slate-900">월납 보험료 제안</HelpHeading>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <label className="block text-[0.875rem] text-slate-500">
            월납 (만원)
            <input value={d.premium} inputMode="numeric" onChange={(e) => setD({ ...d, premium: e.target.value.replace(/[^0-9]/g, '') })} className={inputClass} />
          </label>
          <label className="block text-[0.875rem] text-slate-500">
            납입 기간 (개월)
            <input value={d.months} inputMode="numeric" onChange={(e) => setD({ ...d, months: e.target.value.replace(/[^0-9]/g, '') })} className={inputClass} />
          </label>
          <label className="block text-[0.875rem] text-slate-500">
            환급률 (%)
            <input value={d.rate} inputMode="numeric" onChange={(e) => setD({ ...d, rate: e.target.value.replace(/[^0-9]/g, '') })} className={inputClass} />
          </label>
          <label className="block text-[0.875rem] text-slate-500">
            직전년도 순이익 (만원)
            <input value={d.net} inputMode="numeric" onChange={(e) => setD({ ...d, net: e.target.value.replace(/[^0-9]/g, '') })} className={inputClass} />
          </label>
        </div>
        {sim && aff ? (
          <div data-testid="monthly-result" className="flex flex-col gap-2">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <MetricTile label={`${sim.months}개월 총 납입`} value={manToText(sim.total)} />
              <MetricTile label={`${sim.rate}% 기준 목적자금`} value={manToText(sim.base)} />
              <MetricTile label="직전년도 이익 대비" value={aff.label} tone={AFFORD_TONE[aff.level]} hint={aff.hasBase ? `초록 ${aff.greenLimit.toLocaleString('ko-KR')}만 · 노랑 ${aff.yellowLimit.toLocaleString('ko-KR')}만까지` : undefined} />
            </div>
            <p className="t-sub break-keep text-slate-600">{aff.msg}</p>
            {aff.note && <p className="t-meta break-keep text-slate-400">{aff.note}</p>}
          </div>
        ) : (
          <p className="t-sub text-slate-400">월납 금액을 넣으면 총 납입 · 목적자금 · 적정성(순이익 1억당 초록 300만 · 노랑 600만 기준)이 나옵니다. 아래 시뮬레이션에서 골라도 됩니다.</p>
        )}
        <MonthlySimulation months={months} rate={rate} net={net} current={premium} onPick={(v) => setD({ ...d, premium: String(v) })} />
      </Surface>

      {/* 제안 상태 · 저장 */}
      <Surface className="flex flex-wrap items-end gap-3">
        <label className="block min-w-44 flex-1 text-[0.875rem] text-slate-500 sm:max-w-xs">
          제안 상태
          <select value={d.status} onChange={(e) => setD({ ...d, status: e.target.value })} aria-label="제안 상태" className={inputClass}>
            {PROPOSAL_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <p className="t-sub flex-1 pb-2 break-keep text-slate-500">
          {saved ? `마지막 저장 ${saved.at} · ${saved.status}` : '아직 저장한 제안이 없습니다.'}
        </p>
        <Button variant="primary" onClick={save} disabled={picked.length === 0}>
          제안 저장
        </Button>
      </Surface>

      {/* 계약 준비 */}
      {/* D-122: 지난 제안 — 추가 계약 때 처음 계약 내용이 덮이지 않게 남긴다 */}
      {(record.sales?.pastProposals?.length ?? 0) > 0 && (
        <Disclosure title="지난 제안" hint={`${record.sales?.pastProposals?.length}건 · 계약한 것`}>
          <ul data-testid="past-proposals" className="flex flex-col gap-2">
            {record.sales?.pastProposals?.map((p, i) => (
              <li key={`${p.at}-${i}`} className="rounded-(--radius-control) border border-slate-200 bg-white px-3.5 py-2.5">
                <p className="t-meta text-slate-500">
                  {p.at} · {p.status}
                  {p.feeManwon > 0 ? ` · ${p.feeManwon.toLocaleString('ko-KR')}만원` : ''}
                  {p.monthly ? ` · 월납 ${p.monthly.premium.toLocaleString('ko-KR')}만원` : ''}
                </p>
                <p className="t-sub mt-0.5 break-keep text-slate-800">{p.packages.join(' · ') || '(상품 없음)'}</p>
              </li>
            ))}
          </ul>
        </Disclosure>
      )}

      {!showPrep && (
        <p data-testid="contract-prep-later" className="t-meta break-keep text-slate-500">
          계약 준비(계약 전 확인 · 받을 서류 · 계약 완료로)는 클로징 미팅(3 · 4 · 5차 중 고른 차수)부터 보입니다{path && SALES_PATH_INFO[path].skipClosing ? '' : ' — 현금 · 단계별 계약이면 2차 미팅부터'}.
        </p>
      )}
      {showPrep && (
      <Disclosure title="계약 준비" hint={`체크 ${prepDone}/${CONTRACT_CHECKLIST.length} · 서류 ${docsDone}/${REQUIRED_DOCS.length}`} defaultOpen={stage === 'closing'}>
        <div className="flex flex-col gap-4" data-testid="contract-prep">
          <fieldset>
            <legend className="t-sub font-semibold text-slate-700">계약 전 확인 {prepDone}/{CONTRACT_CHECKLIST.length}</legend>
            <ul className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
              {CONTRACT_CHECKLIST.map((c) => (
                <li key={c}>
                  <label className="t-sub flex items-center gap-2 text-slate-700">
                    <input type="checkbox" checked={prep.has(c)} onChange={(e) => onSave(withContractPrep(record, c, e.target.checked), e.target.checked ? `체크 — ${c}` : `체크 해제 — ${c}`)} className="size-4 accent-brand-600" />
                    {c}
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
          <fieldset>
            <legend className="t-sub font-semibold text-slate-700">받을 서류 {docsDone}/{REQUIRED_DOCS.length}</legend>
            <ul className="mt-1.5 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
              {REQUIRED_DOCS.map((c) => (
                <li key={c}>
                  <label className="t-sub flex items-center gap-2 text-slate-700">
                    <input type="checkbox" checked={prep.has(`서류:${c}`)} onChange={(e) => onSave(withContractPrep(record, `서류:${c}`, e.target.checked), e.target.checked ? `서류 — ${c}` : `서류 해제 — ${c}`)} className="size-4 accent-brand-600" />
                    {c}
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
            <p className="t-sub break-keep text-slate-600">
              {stage === 'contracted'
                ? newPicked.length > 0
                  ? `이미 계약 고객입니다. 새로 고른 상품 ${newPicked.length}개를 추가 계약으로 더합니다${picked.length > newPicked.length ? ` — 이미 계약한 ${picked.length - newPicked.length}개는 빼고` : ''}.`
                  : '이미 계약한 상품만 골라져 있습니다 — 추가로 계약할 상품을 위에서 더 고르세요.'
                : `계약 완료로 넘기면 계약 고객이 되고, 고른 상품 ${picked.length}개가 수금 항목으로 들어갑니다. 받을 날 · 영업자 · 계약 방식은 다음 창에서 확인합니다.`}
            </p>
            <Button
              variant="primary"
              data-testid="proposal-contract"
              disabled={stage === 'contracted' ? newPicked.length === 0 : picked.length === 0}
              onClick={() => setClosing(contractCloseDraft(record, { today: todayLocalDate(), products: picked.map((p) => ({ name: p.name, fee: p.fee })), records }))}
            >
              <FileSignature aria-hidden="true" className="size-4" />
              {stage === 'contracted' ? '추가 계약 → 수금 항목' : '계약 완료로'}
            </Button>
          </div>
        </div>
      </Disclosure>
      )}
      {closing && (
        <ContractCloseSheet
          record={record}
          draft={closing}
          onClose={() => setClosing(null)}
          onSubmit={async (d) => {
            const next = withContractClose(record, d)
            const ok = await onSave(next, contractSavedText(record, next, !!d.more))
            return ok !== false
          }}
        />
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 화면                                                                 */
/* ------------------------------------------------------------------ */

function ProposalContent({ workspaceId }: { workspaceId: string | null }) {
  const location = useLocation()
  const { showToast } = useToast()
  const today = todayLocalDate()
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'catalog' ? 'catalog' : 'client'
  const [records, setRecords] = useState<ClientOpsRecord[]>([])
  const [prices, setPrices] = useState<Record<string, number>>({})
  // D-167: 상품마다 금액 종류(수수료 · 보험) — 고른 것만 따로 저장
  const [kinds, setKinds] = useState<Record<string, FeeKind>>({})
  // D-1022 상품표를 못 읽었으면 원본 값으로 보인다고 알린다(고친 가격이 없는 것이 아니다)
  const [catalogFail, setCatalogFail] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async (quiet = false) => {
    try {
      // D-122: 저장 실패 뒤 다시 읽을 때는 화면을 비우지 않는다 — 적던 제안서 초안이 사라지지 않게
      if (!quiet) setLoading(true)
      const [list, rows] = await Promise.all([listClients(workspaceId), loadCatalog(workspaceId).catch(() => null)])
      setRecords(list)
      if (rows) {
        setPrices(cleanPrices(rows.prices))
        setKinds(cleanKinds(rows.kinds))
      }
      setCatalogFail(!rows)
      setError('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '업체 목록을 불러오지 못했습니다.')
    } finally {
      if (!quiet) setLoading(false)
    }
  }, [workspaceId])
  useEffect(() => {
    void load()
  }, [load])

  const catalog = useMemo(() => catalogWithPrices(prices), [prices])
  const ids = useMemo(() => records.filter((r) => !r.archivedAt).map((r) => r.id), [records])
  const hiring = useSubsidyBooks(workspaceId, ids)
  const live = useMemo(() => records.filter((r) => r.archivedAt === null), [records])
  const grouped = useMemo(
    () => SALES_STAGE_ORDER.map((st) => ({ st, list: live.filter((r) => salesStageOf(r) === st).sort((a, b) => a.companyName.localeCompare(b.companyName, 'ko')) })).filter((g) => g.list.length > 0),
    [live],
  )
  const firstPick = grouped.find((g) => g.st === 'm2' || g.st === 'closing')?.list[0] ?? grouped[0]?.list[0] ?? null
  const clientId = params.get('client') ?? firstPick?.id ?? ''
  const record = live.find((r) => r.id === clientId) ?? null

  const judged = useJudgedOffers(record, today)

  const setView = (v: 'client' | 'catalog') => setParams((p) => { const n = new URLSearchParams(p); if (v === 'catalog') n.set('view', 'catalog'); else n.delete('view'); return n }, { replace: true })
  // D-124: 업체를 바꾸면 기록을 남긴다(뒤로가기로 앞 업체)
  const pick = (id: string) => setParams((p) => { const n = new URLSearchParams(p); n.set('client', id); return n })

  const [book] = useState(() => savedBook<ClientOpsRecord>())
  const persist = async (next: ClientOpsRecord, msg: string): Promise<boolean> => {
    if (next === record) {
      showToast(msg)
      return true
    }
    const before = record
    if (before) book.start(before)
    setRecords((list) => list.map((r) => (r.id === next.id ? next : r)))
    try {
      const saved = await saveClient(next)
      book.done(saved)
      setRecords((list) => list.map((r) => (r === next ? saved : r))) // D-125: 그 사이 더 새로 고친 것이 있으면 늦게 온 응답으로 덮지 않는다
      void settleOfferFollow(workspaceId, before, next) // D-1011 계약 · 보류로 바뀌었으면 열려 있던 '영업 제안 반응 확인' 을 끝낸다
      showToast(msg)
      return true
    } catch (cause) {
      // D-1025 저장이 안 됐으면 화면도 저장 전으로(다시 읽기까지 실패하면 저장된 것처럼 남았다) — 연달아 고쳤으면 마지막으로 저장된 기록으로
      const back = book.back(next.id) ?? before
      if (back) setRecords((list) => list.map((r) => (r === next ? back : r)))
      showToast(cause instanceof Error ? `${cause.message} — 다시 눌러 주세요.` : '저장하지 못했습니다. 다시 눌러 주세요.')
      void load(true)
      return false
    }
  }

  // D-1011 고객에게 나간 제안(제안 완료 · 견적 전달 · 검토 중 …)은 3일 뒤 '영업 제안 반응 확인' 할 일 한 줄 — 진단서 · 공고 안내와 같은 길.
  // 대표가 팀장 화면을 볼 때는 넣지 않는다(대표 이름의 할 일이 팀장 작업공간에 생기지 않게)
  const auth = useContext(AuthContext)
  const userId = auth?.session?.user.id ?? null
  const viewing = useViewingPilot() !== null
  const saveOffer = async (next: ClientOpsRecord, msg: string): Promise<boolean> => {
    const prev = record?.sales?.proposal
    if (!(await persist(next, msg))) return false
    if (viewing) return true
    // 날은 누른 그 순간의 오늘 — 밤새 열어 둔 화면이 어제 날로 세지 않게
    const note = followNote(await ensureOfferFollow({ workspaceId, userId, clientId: next.id, today: todayLocalDate(), prev, next: next.sales?.proposal }), '영업 제안 반응 확인')
    if (note) showToast(`${msg}${note}`)
    return true
  }

  const savePrice = async (id: string, fee: number | null) => {
    try {
      setPrices(cleanPrices(await saveCatalogItem(workspaceId, 'prices', id, fee, cleanPrices)))
      setCatalogFail(false)
      showToast(fee === null ? '원본 가격으로 되돌렸습니다.' : '가격을 고쳤습니다.')
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : '가격을 저장하지 못했습니다.')
    }
  }

  const saveKind = async (id: string, kind: FeeKind) => {
    try {
      setKinds(cleanKinds(await saveCatalogItem(workspaceId, 'kinds', id, kind, cleanKinds)))
      setCatalogFail(false)
      showToast(`${josa(FEE_KIND_LABEL[kind], '으로/로')} 바꿨습니다.`)
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : '저장하지 못했습니다.')
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <ScreenTitle
        title="영업 관리"
        sub={`${today} · 상품·제안 — 추천 상품 · 방문 리포트 · 필요 서류 · 월납 · 계약 준비`}
      />
      <SalesTabs />

      <div role="group" aria-label="상품·제안 보기" data-testid="proposal-view" className="grid grid-cols-2 gap-1 rounded-(--radius-control) bg-slate-100 p-1 sm:inline-flex sm:self-start">
        {([['client', '고객 제안'], ['catalog', `상품표 ${catalog.length}`]] as const).map(([k, label]) => (
          <button key={k} type="button" aria-pressed={view === k} onClick={() => setView(k)} className={`tap rounded-[8px] px-3 py-2 text-[0.875rem] font-semibold sm:px-4 ${view === k ? 'bg-white text-slate-900 shadow-(--shadow-card)' : 'text-slate-500 hover:text-slate-800'}`}>
            {label}
          </button>
        ))}
      </div>

      {error && (live.length > 0 || view === 'catalog') && (
        <p role="alert" className="rounded-(--radius-control) border border-slate-200 bg-white px-4 py-3 text-[0.9375rem] text-danger-700">
          {error}
        </p>
      )}
      {catalogFail && !loading && (
        <p role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-(--radius-control) border border-slate-200 bg-white px-4 py-3 text-[0.9375rem] text-danger-700" data-testid="catalog-read-fail">
          고친 가격을 읽지 못해 원본 가격으로 보여요
          <button type="button" onClick={() => void load(true)} className="tap font-semibold text-brand-700">
            다시 읽기
          </button>
        </p>
      )}

      {loading ? (
        <p className="t-sub text-slate-500">불러오는 중…</p>
      ) : view === 'catalog' ? (
        <CatalogView catalog={catalog} prices={prices} kinds={kinds} onSavePrice={(id, fee) => void savePrice(id, fee)} onSaveKind={(id, k) => void saveKind(id, k)} />
      ) : error && live.length === 0 ? (
        // D-1068 못 읽은 것을 '업체가 없습니다' 라고 하지 않는다
        <LoadFailed onRetry={() => void load()} />
      ) : live.length === 0 ? (
        <div className="rounded-(--radius-panel) border border-slate-200 bg-white px-5 py-12 text-center">
          <PackageSearch aria-hidden="true" className="mx-auto size-9 text-brand-400" />
          <p className="mt-3 text-[1.2rem] font-bold text-slate-900">제안할 업체가 없습니다</p>
          <Link to="/sales/board" className="mt-4 inline-flex font-semibold text-brand-700 hover:underline">영업 보드에서 잠재고객 등록 →</Link>
        </div>
      ) : (
        <>
          {/* D-698 토스처럼 — 입력 상자 대신 고르기 줄(오른쪽 ▾ · 회색 테두리 하나) */}
          <label className="relative flex max-w-xl flex-col gap-1 text-[0.875rem] text-slate-500">
            고객
            <select value={record?.id ?? ''} onChange={(e) => pick(e.target.value)} aria-label="제안할 고객" className={`${inputClass} !mt-0 cursor-pointer appearance-none !border-slate-200 pr-9 font-semibold text-slate-900 hover:bg-slate-50`}>
              {grouped.map((g) => (
                <optgroup key={g.st} label={SALES_STAGE_LABEL[g.st]}>
                  {g.list.map((r) => <option key={r.id} value={r.id}>{r.companyName}</option>)}
                </optgroup>
              ))}
            </select>
            <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 bottom-3.5 size-4 text-slate-400" />
          </label>
          {!record && clientId !== '' && (
            <p role="status" data-testid="client-missing" className="t-body rounded-(--radius-control) border border-slate-200 bg-white px-4 py-3 break-keep text-slate-800">
              이 업체를 찾을 수 없습니다 — 보관했거나 지운 업체일 수 있습니다. 위 칸에서 다른 업체를 골라 주세요.
            </p>
          )}
          {record && (
            <>
              <p className="flex flex-wrap items-center gap-2">
                <Link to={`/ops/clients/${record.id}`} state={fromState(location)} className="t-card inline-flex items-center gap-1 font-bold text-slate-900 hover:text-brand-700 hover:underline">
                  {record.companyName}
                  <ChevronRight aria-hidden="true" className="size-4 text-slate-400" />
                </Link>
                <StageBadge stage={salesStageOf(record)} />
                {record.sales?.proposal && <Badge tone="brand">{record.sales.proposal.status}</Badge>}
                {(record.sales?.interests?.length ?? 0) > 0 && stageReached(record, 'm1done') && <PillList items={record.sales?.interests ?? []} />}
              </p>
              {judged ? (
                <ProposalWork key={record.id} record={record} records={records} catalog={catalog} kinds={kinds} judged={judged} onSave={(n, m) => persist(n, m)} onSaveOffer={saveOffer} hiring={hiring} />
              ) : (
                <p role="status" className="t-sub text-slate-500">맞춤 추천을 읽는 중…</p>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}

export function ProposalPage() {
  return <WorkspaceScope>{(ctx) => <ProposalContent workspaceId={ctx.workspaceId} />}</WorkspaceScope>
}
